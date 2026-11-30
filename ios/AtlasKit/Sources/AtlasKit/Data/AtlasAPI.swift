import Foundation
import os
import Networking

/// The one seam every generation goes through. There is no second HTTP call
/// site in the app: adding a kind means adding a method here.
///
/// Unary requests run through `Networking`'s `URLSessionNetworkClient`; the
/// streamed ones go through `NDJSONStreamer`, which builds the same
/// `HTTPRequest` values and reads the bytes as they land.
public actor AtlasAPI {
    private let client: URLSessionNetworkClient
    private let streamer: NDJSONStreamer
    /// The Supabase access token. `/api/generate` requires a signed-in learner.
    private var accessToken: String?
    /// The open topic — the address the server files what it generates under
    /// (`node_content`). Ambient rather than a parameter on every kind, for the
    /// reason `lib/generationTopic.ts` gives on the web: it is a property of
    /// which map is open, not of what is being asked for, and a kind that
    /// forgets to carry it is a payload the learner generated and does not own.
    private var topicId: String?

    /// The unary half needs the same bound the streamed half already has.
    /// `URLSession.shared` waits 60s for a response and a non-streamed
    /// generation is silent for all of it — the server may still be writing at
    /// 60s and the route allows 300 (`app/api/generate/route.ts`), so the
    /// default killed requests that were about to land. `retain` measured
    /// 49.8s on one call and 60.0s-and-dead on the next.
    private static func generous(_ session: URLSession) -> URLSession {
        guard session === URLSession.shared else { return session }
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = NDJSONStreamer.streamSeconds
        return URLSession(configuration: config)
    }

    /// The deployment this app talks to. Held so `AtlasStore` can point its
    /// data client at the same host without the caller having to say it twice —
    /// generation and learner data are the same server now.
    public nonisolated let baseURL: URL

    public init(baseURL: URL, session: URLSession = .shared) {
        self.baseURL = baseURL
        let session = Self.generous(session)
        client = URLSessionNetworkClient(
            baseURL: baseURL,
            session: session,
            // The status is read here rather than thrown by the client: a 4xx
            // body carries the `code` a screen speaks and the header carries the
            // request id a log needs, and `NetworkError.httpError` drops both.
            successStatusCodes: 0..<600,
            logger: AtlasLog.logger
        )
        streamer = NDJSONStreamer(baseURL: baseURL, session: session)
    }

    /// Where a fresh token comes from: `AtlasStore.bearer()`, which renews one
    /// past its hour. Only the cached token was ever read here, so a judge sent
    /// after an idle hour — no save, no warm in between — came back 401.
    private var renew: (@Sendable () async -> String?)?

    public func setAccessToken(_ token: String?, renew: (@Sendable () async -> String?)? = nil) {
        accessToken = token
        self.renew = renew
    }

    /// Bring the token up to date before a request that carries it.
    private func refresh() async {
        if let renew, let fresh = await renew() { accessToken = fresh }
    }

    public func setTopic(_ id: String?) { topicId = id }

    /// Stamp a request body with where the answer belongs. Every generation
    /// goes through here, so there is one place a kind can be added without
    /// losing its content.
    private func addressed(_ context: [String: JSONValue], _ kind: String) -> [String: JSONValue] {
        var body = context
        body["kind"] = .string(kind)
        if let topicId { body["topicId"] = .string(topicId) }
        return body
    }

    /// Execute and classify. Every unary request in the app lands here, so this
    /// is the only place a transport failure becomes an `AtlasError`.
    private func send(_ request: any HTTPRequest) async throws -> NetworkResponse {
        let response: NetworkResponse
        do {
            response = try await client.execute(request)
        } catch {
            throw AtlasError.transport(error)
        }
        guard (200..<300).contains(response.statusCode) else { throw AtlasError.http(response) }
        return response
    }

    /// Non-streamed generation. Returns the decoded payload for `kind`.
    public func generate<T: Decodable>(_ kind: String, _ context: [String: JSONValue] = [:]) async throws -> T {
        try decoded(kind, try await generated(kind, context))
    }

    /// The payload as it arrived. Kept unread for the kinds that go into the
    /// shared content cache: the web renders fields this client has no property
    /// for (`terms`, `ask`, `encoding`, …), so what is stored has to be the
    /// model's own object and never this client's narrower re-encode of it.
    private func generated(_ kind: String, _ context: [String: JSONValue]) async throws -> JSONValue {
        let body = addressed(context, kind)
        await refresh()
        let response = try await send(try AtlasEndpoint.generate(body, token: accessToken))
        return try decoded(kind, JSONValue.self, from: response.data)
    }

    private nonisolated func decoded<T: Decodable>(_ kind: String, _ value: JSONValue) throws -> T {
        do {
            return try value.decode(T.self)
        } catch {
            throw AtlasError(code: "upstream", message: "could not decode \(kind): \(error)")
        }
    }

    private nonisolated func decoded<T: Decodable>(
        _ kind: String, _ type: T.Type, from data: Data
    ) throws -> T {
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw AtlasError(code: "upstream", message: "could not decode \(kind): \(error)")
        }
    }

    /// Streamed generation: one frame per line, yielded as it lands so a screen
    /// paints on its first item instead of its last.
    public func stream(_ kind: String, _ context: [String: JSONValue] = [:]) -> AsyncThrowingStream<StreamFrame, Error> {
        var body = addressed(context, kind)
        body["stream"] = .bool(true)
        guard let request = try? AtlasEndpoint.generate(body, token: accessToken) else {
            return AsyncThrowingStream {
                $0.finish(throwing: AtlasError(code: "request", message: "could not encode \(kind) context"))
            }
        }
        return streamer.frames(request)
    }

    // MARK: - Kinds

    /// A scoped sub-map offer: what comes back instead of a map when the topic
    /// is a continent rather than a territory.
    public struct ScopeOffer: Codable, Sendable, Hashable {
        public let label: String
        public let note: String
    }

    /// What the map stream produces — concepts as they are written, or the
    /// scope offers that replace them entirely.
    public enum MapEvent: Sendable {
        case nodes([MapNode])
        case scopes([ScopeOffer])
    }

    /// The map, one concept at a time — the only generation in the app that can
    /// never be warmed (its node ids don't exist until it returns) and the one
    /// SPEC §2 asks the learner to *watch*. Each event carries every node so
    /// far, so the canvas paints a real partial map instead of a spinner.
    ///
    /// Frames replace by index, never append: the settling pass re-sends slots
    /// that already landed once a column's height is known.
    ///
    /// `scoped` is a picked offer, `essentials` the "Só ir" on the whole topic:
    /// either way the server never answers too-broad again (#30). Both are
    /// omitted unless true, so an ordinary build keys to the row it always did.
    /// No goal: the server builds the one flow whatever a client sends.
    public func curriculum(
        _ form: OnboardingForm, scoped: Bool = false, essentials: Bool = false,
        language: String = AtlasAPI.language
    ) -> AsyncThrowingStream<MapEvent, Error> {
        var context: [String: JSONValue] = [
            "topic": .string(form.topic),
            "language": .string(language),
            // This client draws the map as it streams and warms behind it, the
            // way the browser does (`clientWarms`, route.ts).
            "clientWarms": .bool(true),
        ]
        if scoped { context["scoped"] = .bool(true) }
        if essentials { context["essentials"] = .bool(true) }
        if let outline = form.outline { context["outline"] = .string(outline) }

        return AsyncThrowingStream { continuation in
            let task = Task {
                var nodes: [MapNode?] = []
                var scopes: [ScopeOffer?] = []
                await refresh()
                do {
                    for try await frame in stream("curriculum", context) {
                        // A partial frame is a half-written concept: a redraw of
                        // prose elsewhere, but not a node anything can place.
                        guard frame.partial != true, let index = frame.i else { continue }
                        switch frame.p {
                        case "nodes":
                            nodes.append(contentsOf: repeatElement(nil, count: max(0, index + 1 - nodes.count)))
                            nodes[index] = try frame.v.decode(MapNode.self)
                            continuation.yield(.nodes(nodes.compactMap { $0 }))
                        case "scopes":
                            scopes.append(contentsOf: repeatElement(nil, count: max(0, index + 1 - scopes.count)))
                            scopes[index] = try frame.v.decode(ScopeOffer.self)
                            continuation.yield(.scopes(scopes.compactMap { $0 }))
                        default: continue
                        }
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    // MARK: - The session phases (screens 14-18)

    /// The progressive kinds all travel the same way: one indexed frame per
    /// item of one named list. Each event carries every item so far, so a
    /// screen paints on its first section instead of its last.
    ///
    /// Partial frames are half-written items. They are dropped unless the kind
    /// asked for them, and even then they are yielded for the redraw only —
    /// never assembled into the list and never handed to the cache.
    ///
    /// A slot the model wrote badly costs that slot, not the pass — one
    /// missing `takeaway` used to throw away every section that had already
    /// landed. The server drops a bad slot the same way now
    /// (`streamJsonObjectsProgressive`); this is the client half of the same
    /// rule, for anything that survives it.
    private func list<T: Decodable & Sendable>(
        _ kind: String, _ part: String, _ context: [String: JSONValue], partials: Bool = false
    ) -> AsyncThrowingStream<Landed<[T]>, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                var items: [T?] = []
                var raw: [JSONValue?] = []
                do {
                    for try await frame in stream(kind, context) {
                        guard frame.p == part, let index = frame.i,
                              let value = try? frame.v.decode(T.self) else { continue }
                        if frame.partial == true {
                            guard partials else { continue }
                            var draft = items
                            draft.append(contentsOf: repeatElement(nil, count: max(0, index + 1 - draft.count)))
                            draft[index] = value
                            continuation.yield(Landed(
                                value: draft.compactMap { $0 }, raw: .null, partial: true
                            ))
                            continue
                        }
                        items.append(contentsOf: repeatElement(nil, count: max(0, index + 1 - items.count)))
                        raw.append(contentsOf: repeatElement(nil, count: max(0, index + 1 - raw.count)))
                        items[index] = value
                        raw[index] = frame.v
                        continuation.yield(Landed(
                            value: items.compactMap { $0 },
                            raw: .array(raw.compactMap { $0 })
                        ))
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// The reading pass, one section at a time — and the section being written
    /// as it is written. Partials are asked for because the first section is
    /// the longest wait in the app and it is pure prose: the screen paints the
    /// paragraphs as they arrive instead of holding a placeholder over them.
    /// A draft carries no takeaway, example or check (`draftConsumeSection`),
    /// which is what `ConsumeChunk.settled` reads.
    public func consume(_ context: [String: JSONValue]) -> AsyncThrowingStream<Landed<[ConsumeChunk]>, Error> {
        list("consume", "chunks", context, partials: true)
    }

    /// One lens over one section — the model view's beats. The only kind that
    /// asks for partials: the server writes a beat's `label` before its `text`
    /// (`lib/server/generate/model.ts`), so a redraw with a label and no prose
    /// is still worth showing on a sheet the learner opened because they were
    /// stuck.
    public func model(_ context: [String: JSONValue]) -> AsyncThrowingStream<Landed<[ConsumeModelBeat]>, Error> {
        list("model", "beats", context, partials: true)
    }

    /// Explain and Perform are answered whole — one object the server
    /// validates together, so there is nothing to paint progressively.
    public func explain(_ context: [String: JSONValue]) async throws -> Landed<ExplainContent> {
        try await whole("explain", context)
    }

    public func perform(_ context: [String: JSONValue]) async throws -> Landed<PerformContent> {
        try await whole("perform", context)
    }

    /// "Ask about this": the learner's own question about a stretch of prose,
    /// answered against that section a paragraph at a time. Never cached —
    /// one learner's selection and one learner's words. Each event is every
    /// paragraph so far, the one being written included (`partial`).
    public func passage(
        topic: String, nodeLabel: String, kicker: String, section: String,
        selection: String, question: String, language: String = AtlasAPI.language
    ) -> AsyncThrowingStream<Landed<[String]>, Error> {
        list("passage", "answer", [
            "topic": .string(topic), "nodeLabel": .string(nodeLabel),
            "kicker": .string(kicker), "section": .string(section),
            "selection": .string(selection), "question": .string(question),
            "language": .string(language),
        ], partials: true)
    }

    /// The one sentence the node drawer says about a concept whose map arrived
    /// without it. Free of `interests` on purpose, exactly as the browser
    /// sends it (`summaryParams`): the sentence is the same for every learner.
    public func summary(
        topic: String, nodeId: String, nodeLabel: String, prereqLabels: [String],
        language: String = AtlasAPI.language
    ) async throws -> String {
        struct Answer: Decodable { let summary: String }
        let answer: Answer = try await generate("summary", [
            "topic": .string(topic), "nodeId": .string(nodeId), "nodeLabel": .string(nodeLabel),
            "prereqLabels": .array(prereqLabels.map(JSONValue.string)), "language": .string(language),
        ])
        return answer.summary
    }

    /// The mock exam, one question per frame — `fetchExamStream`. Each event
    /// is one finished question, so the learner starts on question 1 while the
    /// rest are written. Never cached: a retake is meant to be a new paper.
    /// The stream ending short throws; what landed was already yielded.
    public func exam(
        topic: String, interests: String, pool: [(id: String, label: String)],
        count: Int, difficulty: ExamDifficulty, language: String = AtlasAPI.language
    ) -> AsyncThrowingStream<ExamQuestion, Error> {
        let context: [String: JSONValue] = [
            "topic": .string(topic), "goal": .string("glance"), "interests": .string(interests),
            "pool": .array(pool.map { .object(["id": .string($0.id), "label": .string($0.label)]) }),
            "count": .number(Double(count)), "difficulty": .string(difficulty.rawValue),
            "language": .string(language),
        ]
        return AsyncThrowingStream { continuation in
            let task = Task {
                await refresh()
                var landed = 0
                do {
                    for try await frame in stream("exam", context)
                    where frame.p == "questions" && frame.i != nil && frame.partial != true {
                        guard let question = try? frame.v.decode(ExamQuestion.self), question.valid else { continue }
                        landed += 1
                        continuation.yield(question)
                    }
                    if landed < count {
                        throw AtlasError(code: "upstream", message: "exam stopped after \(landed) of \(count)")
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// `{ content: … }` in, the content decoded *and* kept — the cache stores
    /// the object the model wrote, which is the same one the web stores.
    private func whole<T: Decodable & Sendable>(
        _ kind: String, _ context: [String: JSONValue]
    ) async throws -> Landed<T> {
        let raw = try await generated(kind, context)
        guard let content = raw.fields?["content"] else {
            throw AtlasError(code: "upstream", message: "\(kind) came back without content")
        }
        return Landed(value: try decoded(kind, content), raw: content)
    }

    /// A verdict on the learner's own words. The judge streams — the verdict
    /// lands first and the critique is written into the same slot after it —
    /// so the answer is the *last* complete frame, never the first.
    ///
    ///
    /// `onDraft` sees every judgement frame as it lands — the verdict prefix
    /// first, then the critique being written — for a screen that paints the
    /// report while it is still arriving (Perform, as the web's `judge` does).
    public func judge<T: Decodable & Sendable>(
        _ mode: String, _ context: [String: JSONValue],
        onDraft: (@Sendable (JSONValue) async -> Void)? = nil
    ) async throws -> T {
        var body = context
        body["mode"] = .string(mode)
        await refresh()
        var verdict: T?
        // The verdict-prefix frame (`judgeStream`'s `firstShape` — `{"quality"}`,
        // `{"verdicts"}`, `{"outcome"}`) rides out as a *complete* frame, not a
        // partial: it carries the classification and none of the critique. So a
        // frame that does not decode is the prefix, not a failure — skip it and
        // keep the last one that does, the same way the list collector above
        // does. Decoding it with `try` failed every Socratic, Feynman and
        // Crucible answer with "we couldn't grade your answer".
        for try await frame in stream("judge", body) where frame.p == "judgement" {
            if let onDraft { await onDraft(frame.v) }
            guard frame.partial != true else { continue }
            verdict = (try? frame.v.decode(T.self)) ?? verdict
        }
        guard let verdict else {
            throw AtlasError(code: "upstream", message: "the judge returned nothing")
        }
        return verdict
    }

    // MARK: - Retain (screen 19)

    /// The day's new cards. A card factory, not a queue: it is asked only about
    /// nodes that have none yet, and what it returns is scheduled locally from
    /// then on.
    public func retain(topic: String, budgetMin: Int,
                       nodes: [(id: String, label: String, state: NodeState, summary: String?,
                                takeaways: [String], reading: String)],
                       interests: String, language: String = AtlasAPI.language) async throws -> Landed<[ReviewCard]> {
        let landed: Landed<RetainContent> = try await whole("retain", [
            "topic": .string(topic),
            "budgetMin": .number(Double(budgetMin)),
            "interests": .string(interests),
            "language": .string(language),
            // The summary travels when the node has one, exactly as the browser
            // sends it (`retainPlan`): it grounds each card in what the node
            // taught, and it is part of the shared `content_cache` key — leaving
            // it out paid for a second draft of the same rotation.
            "nodes": .array(nodes.map { node in
                var fields: [String: JSONValue] = [
                    "id": .string(node.id), "label": .string(node.label),
                    "state": .string(node.state.rawValue),
                ]
                if let summary = node.summary, !summary.isEmpty { fields["summary"] = .string(summary) }
                if !node.takeaways.isEmpty { fields["takeaways"] = .array(node.takeaways.map(JSONValue.string)) }
                if !node.reading.isEmpty { fields["reading"] = .string(node.reading) }
                return .object(fields)
            }),
        ])
        return Landed(value: landed.value.cards, raw: landed.raw)
    }

    // MARK: - The account

    /// Delete the account and every row behind it. The server wipes the data;
    /// the caller signs out.
    public func deleteAccount() async throws {
        await refresh()
        _ = try await send(AtlasEndpoint.deleteAccount(token: accessToken))
    }

    /// The text of a source file the map prompt is grounded in (`/api/extract`).
    public func extract(_ file: Data, name: String) async throws -> String {
        struct Extracted: Decodable { let text: String }
        await refresh()
        let response = try await send(AtlasEndpoint.extract(file, name: name, token: accessToken))
        return try JSONDecoder().decode(Extracted.self, from: response.data).text
    }

    /// A signed URL for a figure drawn from `prompt` (`/api/example-image`).
    /// Billed per draw and cached per learner on the server.
    public func exampleImage(_ prompt: String) async throws -> URL {
        struct Drawn: Decodable { let url: URL }
        await refresh()
        let response = try await send(try AtlasEndpoint.exampleImage(prompt, token: accessToken))
        return try JSONDecoder().decode(Drawn.self, from: response.data).url
    }

    // MARK: - Read-aloud

    /// One segment of prose, synthesized. The response also carries per-word
    /// timing; nothing on mobile reads along yet, so only the audio is decoded.
    /// ponytail: no marks — add them when a screen highlights the spoken word.
    public func speech(_ text: String, language: String = AtlasAPI.language) async throws -> Data {
        struct Clip: Decodable { let audio: String }
        await refresh()
        let response = try await send(
            try AtlasEndpoint.speech(text: text, language: language, token: accessToken)
        )
        let clip = try JSONDecoder().decode(Clip.self, from: response.data)
        guard let audio = Data(base64Encoded: clip.audio) else {
            throw AtlasError(code: "upstream", message: "speech response carried no audio")
        }
        return audio
    }

    /// The language content is generated in — the device's until screen 13
    /// says otherwise. Written only from the settings screen (main actor), read
    /// from every context builder, which is why the write is stated unsafe
    /// rather than wrapped in a lock nothing contends for.
    public nonisolated(unsafe) static var language: String = deviceLanguage

    /// The bundle's own language, not the device's raw locale: the interface
    /// is localised by the String Catalogue, and iOS lets a learner set a
    /// language for *this app* alone. Reading what the app is actually being
    /// drawn in keeps the prose the model writes in the language on screen.
    public nonisolated static var deviceLanguage: String {
        Bundle.main.preferredLocalizations.first?.hasPrefix("pt") == true ? "pt-BR" : "en"
    }

    /// The two languages screen 13 offers — the same pair the web app ships.
    public static let languages = ["pt-BR", "en"]
}

/// Request and response bodies are the learner's own material. The package
/// redacts credential *headers*, not bodies — which is why `AtlasAuth`, whose
/// bodies are the credentials, passes no logger at all — and the prose is
/// theirs, so it only ever goes to a debug console, never to a shipped build's log.
enum AtlasLog {
    /// For the handful of places that report a state rather than a request —
    /// an `?error=` the web started sending that this build does not know.
    static let log = Logger(subsystem: "com.joaoigor.atlas", category: "atlas")

    static var logger: (any NetworkLogging)? {
        #if DEBUG
        ConsoleNetworkLogger()
        #else
        nil
        #endif
    }
}
