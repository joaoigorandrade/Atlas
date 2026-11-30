import Observation
import SwiftUI

/// A section's check, answered once — `ConsumeProgress.checks[id]`. `oi` is -1
/// when the learner's own words matched none of the options.
struct CheckAnswer: Equatable {
    let oi: Int
    let correct: Bool
}

/// The lens sheet's whole request: which lens, over which section, with the
/// context it is generated from. Built when the chip is tapped rather than in
/// `body` — a view computes nothing a stored property could carry
/// (`ios/AGENTS.md` §MVVM) — and non-optional throughout, so the sheet can
/// never open on a request that was never made.
struct LensRequest: Identifiable {
    let lens: AltKey
    let chunk: ConsumeChunk
    let context: [String: JSONValue]
    var id: String { "\(chunk.id):\(lens.rawValue)" }
}

/// An open "ask about this" — the learner's own question about the section on
/// screen, answered against it a paragraph at a time. `PassageAsk`.
struct PassageAsk {
    enum Status { case composing, asking, done, failed }
    let chunkId: String
    var question = ""
    var parts: [String] = []
    var status = Status.composing
}

/// Screen 14's state: which section is being read and how its check went. The
/// sections themselves are not state here — they live in the run's warm cache,
/// which is what lets a pass written before this screen opened arrive with no
/// wait at all.
@Observable
@MainActor
final class ConsumeViewModel {
    /// The stream is still going — the last section on screen isn't the last one.
    private(set) var writing = true
    private(set) var index = 0
    /// Each section's check, answered once — right, or wrong with the right
    /// option shown. A second pick after a miss is elimination, not
    /// comprehension, so a miss is kept for the recap and the reading goes on.
    private(set) var answers: [String: CheckAnswer]
    /// The last answer on this section, for the haptic — nil until it is given.
    private(set) var grade: Bool?
    /// The judge's read of the learner's own words on this section's check.
    private(set) var read = ""
    /// The end of the section has been on screen. The check is held back until
    /// then: a gate answerable without scrolling past the prose is a gate that
    /// no longer implies reading. Mirrors `SectionCheck`'s observer.
    private(set) var reachedEnd = false
    /// The last section turn went backwards, so the page turn animates that way.
    private(set) var goingBack = false
    private(set) var message = ""
    /// A pretest answer waiting on its confidence tap: given, but not yet
    /// counted. `said` is their own words, when they wrote it.
    private(set) var held: (oi: Int, said: String?)?
    /// Sections folded to their takeaway — the learner had them already, or
    /// skipped them. `ConsumeProgress.collapsed`.
    private(set) var collapsed: Set<String>
    /// The reading is done and the closing recap has the screen.
    private(set) var recap = false
    /// The open "ask about this", if any.
    private(set) var passage: PassageAsk?

    // The open answer box — the check is asked in the learner's own words first.
    var draft = ""
    var ownWords = true
    var question = ""
    private(set) var judging = false
    private(set) var judgeError = ""
    let dictation = Dictation()

    /// Which lens is open over the prose, if any. Bound by the sheet.
    var lens: LensRequest?
    let speaker = Speaker()

    private let session: SessionViewModel
    private let api: AtlasAPI
    /// The pass's address in the warm cache, built once.
    private let key: String
    /// The check asked before each section (W3.3): `true` the learner had it,
    /// `false` the guess missed. `ConsumeProgress.pretest`.
    private var guesses: [String: Bool]
    /// The confidence tap beside each guess — `ConsumeProgress.stakes`.
    private var stakes: [String: Int]
    /// Sections whose prose was on screen while still being written. The check
    /// landing must not put a pretest over what the learner is already reading.
    private var readBare: Set<String> = []
    /// The most sections this pass has ever had — the rail never shrinks.
    private var seenTotal: Int

    init(session: SessionViewModel, api: AtlasAPI) {
        self.session = session
        self.api = api
        key = session.store.address("consume", session.node)
        let progress = session.store.reading(session.node.id)
        index = max(0, progress?.idx ?? 0)
        guesses = progress?.pretest ?? [:]
        stakes = progress?.stakes ?? [:]
        seenTotal = progress?.total ?? 0
        let record = session.store.consumeProgress[session.node.id]?.fields ?? [:]
        // The browser writes `{ oi, correct }`; a bare `true` is a pass with no
        // pick to mark (`normaliseConsumeProgress`).
        answers = (record["checks"]?.fields ?? [:]).compactMapValues { value -> CheckAnswer? in
            if case .bool(true) = value { return CheckAnswer(oi: -1, correct: true) }
            guard case .bool(let correct)? = value.fields?["correct"] else { return nil }
            let oi = if case .number(let n)? = value.fields?["oi"] { Int(n) } else { -1 }
            return CheckAnswer(oi: oi, correct: correct)
        }
        collapsed = Set((record["collapsed"]?.fields ?? [:]).compactMap { id, value -> String? in
            if case .bool(true) = value { id } else { nil }
        })
    }

    var node: ConceptNode { session.node }
    var chunks: [ConsumeChunk] { session.store.warm.content(key) ?? [] }
    var chunk: ConsumeChunk? { chunks[safe: index] }
    var next: ConsumeChunk? { chunks[safe: index + 1] }
    var answer: CheckAnswer? { chunk.flatMap { answers[$0.id] } }

    /// The rung the reading hands on to, named only while one is still owed.
    var nextLabel: String? { session.handOff?.label }

    /// The pass stopped part-way: the notice belongs under the last section
    /// that landed — that is where the reading actually ran out.
    var incomplete: Bool { !message.isEmpty && !chunks.isEmpty && next == nil }

    /// The section can be left: its check is answered, right or wrong. A
    /// section still being written cannot — its check has not been written.
    var checkDone: Bool {
        guard let chunk else { return true }
        guard chunk.settled else { return false }
        return chunk.check == nil || answers[chunk.id] != nil
    }

    /// Sections the reading actually has. The one being written is on screen
    /// but not counted: it can still fail.
    var landed: Int { chunks.filter(\.settled).count }

    var rail: [Color?] {
        (0..<max(landed, seenTotal)).map {
            $0 < index ? Palette.accent : ($0 == index ? NodeState.frontier.color : nil)
        }
    }

    var railValue: Text {
        writing
            ? Text("Seção \(index + 1)")
            : Text("Seção \(index + 1) de \(max(landed, seenTotal))")
    }

    /// The prose as it is spoken — `segmentsForChunk`.
    var spoken: [String] {
        guard let chunk, chunk.settled else { return [] }
        var segments = chunk.body
        if let example = chunk.example {
            segments.append(example.title)
            segments.append(contentsOf: example.steps)
        }
        segments.append(chunk.takeaway)
        return segments.map(Markdown.plain)
    }

    var waitingCopy: String { message.isEmpty ? String(localized: "Escrevendo sua leitura…") : message }

    var preferredLens: AltKey? { session.store.preferredLens }

    func load() async {
        writing = true
        message = ""
        if let error = await session.store.consume(node) {
            message = ErrorCopy.sentence(for: error, doing: String(localized: "escrever sua leitura"))
        }
        writing = false
        if !chunks.isEmpty, index > chunks.count - 1 { index = chunks.count - 1 }
    }

    // MARK: - The check

    /// The section's check comes first, before its prose (W3.3): once, and only
    /// on a section never answered either way nor read while being written.
    var pretesting: Bool {
        guard let chunk, chunk.settled, chunk.check != nil else { return false }
        return guesses[chunk.id] == nil && answers[chunk.id] == nil && !readBare.contains(chunk.id)
    }

    var folded: Bool { chunk.map { collapsed.contains($0.id) } ?? false }
    /// The guess before reading missed — the check at the end says so.
    var guessMissed: Bool { answer == nil && chunk.map { guesses[$0.id] == false } == true }

    /// What the pretest came to, worn on the section afterwards (`PretestMark`):
    /// on a folded one, that the learner already had it; on an open one, until
    /// its check is answered, that the guess missed or was right but unsure.
    var pretestNote: LocalizedStringKey? {
        guard let chunk, let right = guesses[chunk.id] else { return nil }
        if folded { return right ? "Você já sabia isto — a seção completa está a um toque" : nil }
        guard answers[chunk.id] == nil else { return nil }
        return right ? "Seu palpite acertou, mas sem certeza — leia para ter certeza"
                     : "Seu palpite antes da leitura errou — a resposta está aqui"
    }
    /// A miss the learner was very sure of — the one that sticks.
    var confidentMiss: Bool {
        guard let chunk, !folded, answers[chunk.id] == nil else { return false }
        return guesses[chunk.id] == false && stakes[chunk.id] == 2
    }

    /// The end-of-section check, answered once. A miss shows the right option
    /// and the reading goes on; the recap names it.
    func pick(_ option: Int) {
        guard !pretesting, answer == nil, let chunk, let check = chunk.check else { return }
        let correct = check.opts[safe: option]?.correct == true
        answers[chunk.id] = CheckAnswer(oi: option, correct: correct)
        grade = correct
        session.markWorked()
        session.store.note(section: chunk.id, of: node.id, check: answers[chunk.id])
        note()
    }

    /// The pretest's one answer, held for its confidence tap before it counts.
    func guess(_ option: Int, said: String? = nil) {
        guard pretesting, held == nil else { return }
        held = (option, said)
    }

    /// The confidence on the held guess (`afterPretest`). Right and at least
    /// fairly sure passes the check and folds the section to its takeaway;
    /// right but unsure is a guess, so the section is read and checked; a miss
    /// reveals nothing, so the check at the end is still a real question.
    func bet(_ stake: Int) {
        guard pretesting, let option = held?.oi, let chunk, let check = chunk.check else { return }
        held = nil
        let right = check.opts[safe: option]?.correct == true
        guesses[chunk.id] = right
        stakes[chunk.id] = stake
        let known = right && stake != 0
        if known {
            answers[chunk.id] = CheckAnswer(oi: option, correct: true)
            collapsed.insert(chunk.id)
            grade = true
        }
        session.markWorked()
        session.store.note(section: chunk.id, of: node.id, check: known ? answers[chunk.id] : nil,
                           guess: right, stake: stake, collapsed: known ? true : nil)
        note()
    }

    /// Their own words, judged onto the check's options — the pretest's guess
    /// or the end-of-section answer, whichever is on screen.
    func submitOwnWords() {
        guard !judging, let chunk, let check = chunk.check else { return }
        let said = draft.trimmed
        guard !said.isEmpty else { return }
        dictation.flush()
        judging = true
        judgeError = ""
        Task {
            defer { judging = false }
            do {
                let verdict = try await session.store.judgeChoice(
                    nodeLabel: node.label, question: check.q,
                    options: check.opts.map(\.label), answer: said)
                guard self.chunk?.id == chunk.id else { return }
                if pretesting {
                    guess(verdict.index, said: said)
                } else {
                    read = verdict.read
                    pick(verdict.index)
                }
            } catch {
                judgeError = ErrorCopy.sentence(for: error, doing: String(localized: "ler sua resposta"))
            }
        }
    }

    /// Fold the section to its takeaway, or open it again (`onToggleCollapse`).
    func toggleFold() {
        guard let chunk else { return }
        let fold = !collapsed.contains(chunk.id)
        if fold { collapsed.insert(chunk.id) } else { collapsed.remove(chunk.id) }
        session.store.note(section: chunk.id, of: node.id, collapsed: fold)
        note()
    }

    func reachEnd() { reachedEnd = true }

    /// The section on screen is still being written — its prose is being read.
    func sawWriting(_ id: String) { readBare.insert(id) }

    // MARK: - Moving through the pass

    func revisit(_ section: Int) {
        guard section >= 0, section < index else { return }
        turn(to: section, back: true)
    }

    func advance() {
        turn(to: index + 1, back: false)
        note()
    }

    private func turn(to section: Int, back: Bool) {
        speaker.stop()
        withAnimation(Motion.standard) {
            goingBack = back
            index = section
            grade = nil
            read = ""
            held = nil
            draft = ""
            judgeError = ""
            reachedEnd = false
            passage = nil
            speaker.clearMessage()
        }
    }

    /// The last section is done: the recap says what the reading added before
    /// the next phase starts taking it away again.
    func finish() {
        guard checkDone else { return }
        speaker.stop()
        note()
        withAnimation(Motion.enter) { recap = true }
    }

    /// The recap's CTA — on to whatever the plan owes next.
    func begin() { session.advance() }

    /// Every section known before it was read, each guess sure (W3.4).
    var knewAll: Bool {
        let reading = ReadingProgress(total: landed, pretest: guesses, stakes: stakes,
                                      finished: true, handedOff: false)
        return recap && pretestClean(reading, sections: landed)
    }
    var proofLabel: String { proofGate(node.plan).label }

    /// "Já sei isso" — from the header at any point, or the recap's "you knew
    /// every section": straight to the proof gate under a challenge.
    func knowIt() {
        speaker.stop()
        note()
        session.skipKnown()
    }

    // MARK: - The recap

    var recapRows: [(takeaway: String, flag: LocalizedStringKey?)] {
        chunks.filter(\.settled).map { chunk in
            let flag: LocalizedStringKey? = collapsed.contains(chunk.id) ? "pulada"
                : answers[chunk.id]?.correct == false ? "pergunta errada · revise esta" : nil
            return (chunk.takeaway, flag)
        }
    }
    var sectionsRead: Int { chunks.filter { $0.settled && !collapsed.contains($0.id) }.count }
    var readMinutes: Int {
        let words = chunks.reduce(0) { sum, chunk in
            sum + (chunk.body + (chunk.example?.steps ?? [])).joined(separator: " ")
                .split(whereSeparator: \.isWhitespace).count
        }
        return max(1, Int((Double(words) / 200).rounded()))
    }

    // MARK: - Ask about this

    /// The keyboard path of the web's highlight-to-ask: the question is about
    /// the whole section. ponytail: no selection gesture — SwiftUI `Text`
    /// exposes no selection; a `UITextView` wrapper adds it if asked for.
    func openPassage() {
        guard let chunk else { return }
        speaker.stop()
        question = ""
        withAnimation(Motion.standard) { passage = PassageAsk(chunkId: chunk.id) }
    }

    func closePassage() { withAnimation(Motion.standard) { passage = nil } }

    /// Ask it — answered against the section on screen, streamed back a
    /// paragraph at a time. A failure re-asks the same question.
    func ask() {
        guard let open = passage, open.status != .asking,
              let chunk = chunks.first(where: { $0.id == open.chunkId }) else { return }
        dictation.flush()
        let asked = open.status == .composing ? question.trimmed : open.question
        passage = PassageAsk(chunkId: chunk.id, question: asked, status: .asking)
        let section = ([chunk.body.joined(separator: "\n\n")]
            + (chunk.example.map { [$0.title] + $0.steps } ?? []) + [chunk.takeaway])
            .filter { !$0.isEmpty }.joined(separator: "\n\n")
        let topic = session.store.subject, label = node.label
        Task {
            do {
                let stream = await api.passage(topic: topic, nodeLabel: label, kicker: chunk.kicker,
                                               section: section, selection: section, question: asked)
                for try await landed in stream {
                    guard passage?.chunkId == chunk.id, passage?.status == .asking else { return }
                    passage?.parts = landed.value
                }
                if passage?.chunkId == chunk.id { passage?.status = .done }
            } catch {
                if passage?.chunkId == chunk.id { passage?.status = .failed }
            }
        }
    }

    // MARK: - Lenses and voice

    func open(_ lens: AltKey) {
        guard let chunk else { return }
        speaker.stop()
        session.store.noteLens(lens)
        self.lens = LensRequest(lens: lens, chunk: chunk, context: lensContext(lens, chunk))
    }

    func toggleReadAloud() { speaker.toggle(spoken, api: api) }

    func stopReadAloud() { speaker.stop() }

    /// How far the reading got, written where the map can read it. Reaching
    /// the last section is not finishing the pass: only an answered check on
    /// the last section of a stream that has stopped is (`finishConsume`).
    private func note() {
        seenTotal = max(seenTotal, landed)
        session.store.note(
            reading: node.id, idx: index, total: seenTotal,
            finished: !chunks.isEmpty && index >= chunks.count - 1 && !writing && checkDone
        )
    }

    private func lensContext(_ lens: AltKey, _ chunk: ConsumeChunk) -> [String: JSONValue] {
        var context = session.context
        context["lens"] = .string(lens.rawValue)
        context["kicker"] = .string(chunk.kicker)
        context["sectionBody"] = .array(chunk.body.map { .string($0) })
        context["takeaway"] = .string(chunk.takeaway)
        return context
    }
}

extension AtlasStore {
    /// One section's answers, in the browser's `ConsumeProgress` shape —
    /// `{ oi, correct }` per check, a miss included, so the recap here and
    /// there names the same one. Nil means "no news". `note(reading:)` after
    /// it fills in the rest of the record.
    func note(section id: String, of node: String, check: CheckAnswer? = nil,
              guess: Bool? = nil, stake: Int? = nil, collapsed: Bool? = nil) {
        var record = consumeProgress[node]?.fields ?? [:]
        func put(_ key: String, _ value: JSONValue?) {
            guard let value else { return }
            var field = record[key]?.fields ?? [:]
            field[id] = value
            record[key] = .object(field)
        }
        put("checks", check.map { .object(["oi": .number(Double($0.oi)), "correct": .bool($0.correct)]) })
        put("pretest", guess.map(JSONValue.bool))
        put("stakes", stake.map { .number(Double($0)) })
        put("collapsed", collapsed.map(JSONValue.bool))
        consumeProgress[node] = .object(record)
    }
}
