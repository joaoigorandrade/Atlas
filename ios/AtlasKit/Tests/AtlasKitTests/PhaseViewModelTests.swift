import Foundation
import PencilKit
import Testing
@testable import AtlasKit

/// The phase screens' view models. Each drives its view
/// model over content seeded the way the server's rows arrive, and pins the
/// behaviour a review found broken or unguarded — the gates themselves live in
/// `PhaseGateTests`.

private let learned = ConceptNode(id: "m", label: "Derivada", phasePlan: [.consume, .retain])

/// One node on the phase under test, its content already in the warm cache.
/// Every rung before it is in the ledger, so the session opens on it as owed.
@MainActor
private func pass(_ phase: Phase, _ payload: String, withLearned: Bool = false) throws -> (AtlasStore, SessionViewModel) {
    let node = ConceptNode(id: "n", label: "Limite", phasePlan: [phase, .retain])
    let store = AtlasStore(
        api: AtlasAPI(baseURL: URL(string: "https://atlas.test")!),
        auth: AtlasAuth(),
        graph: ConceptGraph(nodes: withLearned ? [node, learned] : [node], edges: []),
        states: withLearned ? ["n": .learning, "m": .mastered] : ["n": .learning],
        subject: "Cálculo I"
    )
    if withLearned { store.phasesDone["m"] = [.consume] }
    store.phasesDone["n"] = Array(ladder.prefix { $0 != phase })
    let raw = try JSONDecoder().decode(JSONValue.self, from: Data(payload.utf8))
    store.seedWarm([RunStore.ContentItem(nodeId: "n", kind: phase.rawValue, variant: "", payload: raw)])
    return (store, SessionViewModel(node: node, store: store))
}

// MARK: - Perform

@MainActor
@Test func performRerunsTheSameCaseFromABlankPage() async throws {
    let (_, session) = try pass(.perform, #"""
    {"nodeId":"n","nodeLabel":"Limite","task":"t","scaffold":"s",
     "steps":[{"id":"s1","step":"p","mustShow":["x"],"loadBearing":true}]}
    """#)
    let model = PerformViewModel(session: session, api: session.store.api)
    await model.load()
    model.work = "primeiro passo…"
    model.nudge()
    #expect(model.nudged)
    model.rerun()
    #expect(model.work.isEmpty)
    #expect(model.steps.count == 1)
}

@MainActor
@Test func performTakesADrawingAloneAsARun() async throws {
    let (_, session) = try pass(.perform, #"""
    {"nodeId":"n","nodeLabel":"Limite","task":"t","scaffold":"s",
     "steps":[{"id":"s1","step":"p","mustShow":["x"],"loadBearing":true}]}
    """#)
    let model = PerformViewModel(session: session, api: session.store.api)
    await model.load()
    #expect(!model.canSubmit)
    let points = [CGPoint(x: 10, y: 10), CGPoint(x: 80, y: 60)].map {
        PKStrokePoint(location: $0, timeOffset: 0, size: CGSize(width: 3, height: 3),
                      opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
    }
    let stroke = PKStroke(ink: PKInk(.pen, color: .black),
                          path: PKStrokePath(controlPoints: points, creationDate: .now))
    model.drawing = PKDrawing(strokes: [stroke])
    #expect(model.canSubmit)
    #expect(model.drawing.judgeDataURL?.hasPrefix("data:image/png;base64,") == true)
    model.rerun()
    #expect(model.drawing.strokes.isEmpty)
}

// MARK: - Explain

@MainActor
@Test func anExplainPassFoundOnTheSecondTryClosesTheRung() async throws {
    let (store, session) = try pass(.explain, #"""
    {"nodeId":"n","nodeLabel":"Limite","problem":"p","analogy":{"text":"a","breaks":"b"},
     "order":["1","2","3"],"misconception":{"belief":"m","tempting":"t"},
     "checkBack":{"question":"q","rightAnswer":"r"},
     "listener":{"says":"s","replies":[
       {"label":"x","correct":false,"why":"w"},{"label":"y","correct":true,"why":"w"}]}}
    """#)
    let model = ExplainViewModel(session: session)
    await model.load()
    #expect(model.cards.count == 1 && !model.checking)
    for _ in 1..<ExplainCard.allCases.count { model.reveal() }
    #expect(model.checking)
    model.pick(0)
    #expect(model.picked?.correct == false)
    #expect(model.open.map(\.index) == [1])
    model.pick(1)
    #expect(model.session.done)
    model.advance()
    #expect(store.phasesDone["n"]?.contains(.explain) == true)
}
