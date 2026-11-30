import Foundation
import Testing
@testable import AtlasKit

/// `finish()` is the one write that ends onboarding: no placement, the map is
/// committed as it lands, and a second map under a subject the learner already
/// has is refused before it replaces that run's row. Pinned over the real stream.

/// Answers `/api/generate`: the map as NDJSON frames. Enough of the server for the state machine to run end to end.
private final class Stub: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    /// `URLProtocol` moves an uploaded body onto the stream, so `httpBody` is
    /// nil by the time it arrives here.
    private var kind: String {
        var data = request.httpBody
        if data == nil, let stream = request.httpBodyStream {
            stream.open()
            defer { stream.close() }
            var bytes = Data()
            var buffer = [UInt8](repeating: 0, count: 4096)
            while stream.hasBytesAvailable {
                let read = stream.read(&buffer, maxLength: buffer.count)
                guard read > 0 else { break }
                bytes.append(contentsOf: buffer[0..<read])
            }
            data = bytes
        }
        let body = String(data: data ?? Data(), encoding: .utf8) ?? ""
        return body.contains("\"curriculum\"") ? "curriculum" : "other"
    }

    static let nodeIds = ["a", "b", "c", "d"]

    override func startLoading() {
        // One frame per concept, the shape `NDJSONStreamer` reads; anything
        // else (a topic create) gets an empty object.
        let body = kind == "curriculum"
            ? Self.nodeIds.enumerated().map { index, id in
                #"{"p":"nodes","i":\#(index),"v":{"id":"\#(id)","label":"\#(id)","g":\#(index),"week":0,"x":0,"y":0,"prereqs":[]}}"#
            }.joined(separator: "\n")
            : "{}"
        let response = HTTPURLResponse(
            url: request.url!, statusCode: 200, httpVersion: nil,
            headerFields: ["Content-Type": "application/json"]
        )!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

@MainActor private func onboarding() -> (OnboardingViewModel, AtlasStore) {
    let config = URLSessionConfiguration.ephemeral
    config.protocolClasses = [Stub.self]
    let store = AtlasStore(
        api: AtlasAPI(baseURL: URL(string: "https://atlas.test")!, session: URLSession(configuration: config)),
        auth: AtlasAuth()
    )
    return (OnboardingViewModel(store: store), store)
}

@MainActor
@Test func aBuiltMapIsCommittedWithNoPlacementInBetween() async {
    let (model, store) = onboarding()
    model.form.topic = "Cálculo I"
    model.buildMap()
    for _ in 0..<80 where !model.committed {
        try? await Task.sleep(for: .milliseconds(100))
    }
    #expect(model.committed)
    #expect(store.graph.nodes.map(\.id) == Stub.nodeIds)
    #expect(store.phasesDone.isEmpty)
    // The map was generated in this language, so the run records it.
    #expect(store.language == AtlasAPI.language)
    #expect(store.subject == "Cálculo I")

    // The dock can call `finish()` twice; the second must not write over a run
    // the learner has already started working in.
    store.states["c"] = .mastered
    model.finish()
    #expect(store.states["c"] == .mastered)
}

@MainActor
@Test func asecondMapUnderAsubjectAlreadyInTheLibraryIsRefused() {
    let (model, store) = onboarding()
    store.library = [try! JSONDecoder().decode(AtlasRun.self, from: Data(#"{"id":"t1","subject":"Cálculo I","graph":{"nodes":[],"edges":[]}}"#.utf8))]
    // Normalised the same way `finish()` normalises it: the collision is on the
    // row's key, not on what was typed.
    model.form.topic = "  Cálculo I  "
    model.buildMap()

    #expect(model.stage == .welcome)
    #expect(!model.message.isEmpty)
    #expect(store.subject.isEmpty)
}
