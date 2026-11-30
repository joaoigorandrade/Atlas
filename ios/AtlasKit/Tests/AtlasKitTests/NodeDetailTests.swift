import Foundation
import Testing
@testable import AtlasKit

/// What the drawer's one button says and where it goes. Both are silent when
/// wrong — a mastered node used to read "Começar · Retained" and open the
/// Crucible, and a gap node used to read "Bloqueado" with no way out of it.

/// `done` is the node's phase ledger — the record mastery is *derived* from. A
/// state with no ledger behind it is not a state any real node reaches, so the
/// drawer is built from both.
@MainActor private func drawer(
    _ state: NodeState, reviewed: Bool = false, done: [Phase] = []
) -> NodeDetailViewModel {
    let store = AtlasStore(
        api: AtlasAPI(baseURL: URL(string: "https://atlas.test")!),
        auth: AtlasAuth(),
        graph: ConceptGraph(
            nodes: [
                ConceptNode(id: "lat", label: "Limites laterais", state: .mastered),
                ConceptNode(id: "cadeia", label: "Regra da cadeia"),
                ConceptNode(id: "lacuna", label: "Fatoração", summary: "Não fechou.", state: .gap, gap: true),
            ],
            edges: [ConceptEdge("lat", "cadeia"), ConceptEdge("cadeia", "lacuna", dashed: true)]
        ),
        // An unmet prerequisite is the only thing that leaves a node locked —
        // with "lat" mastered the display derives Fronteira instead.
        // Frontier is never stored — it is an unknown node whose prerequisites
        // are met, which is what the display derives it from.
        states: [
            "lat": state == .unknown ? .unknown : .mastered,
            "cadeia": state == .frontier ? .unknown : state, "lacuna": .gap,
        ],
        subject: "Cálculo I"
    )
    if reviewed { store.reviewed.insert("cadeia") }
    if !done.isEmpty { store.phasesDone["cadeia"] = done }
    let id = state == .gap ? "lacuna" : "cadeia"
    return NodeDetailViewModel(node: store.graph.nodes.first { $0.id == id }!, store: store)
}

@MainActor
@Test func aFinishedNodeIsSentToTheReviewWhenItHasACardDue() {
    let full = planGates(ladder)
    for reviewed in [false, true] {
        let model = drawer(.mastered, reviewed: reviewed, done: full)
        // A card with no scheduler state yet is brand new, which is due now.
        model.store.cards = [StoredCard(id: "c1", nodeId: "cadeia", type: .recall, source: "", back: "b")]
        // The action is what the CTA opens: Retido routes to the Review tab.
        #expect(model.action == .retain)
        #expect(!model.isLocked)
    }
}

@MainActor
@Test func aFinishedNodeWithNothingDueOffersItsProofGate() {
    // The Review tab would open on everything but this concept, so the drawer
    // offers to prove it again instead.
    let model = drawer(.mastered, reviewed: true, done: planGates(ladder))
    #expect(model.action == proofGate(model.plan))
    #expect(model.action != .retain)
}

@MainActor
@Test func aGapHasItsOwnWayIn() {
    let model = drawer(.gap)
    #expect(model.isGap)
    // A pre-pivot gap runs no plan of its own: no index, no pass to open.
    #expect(model.current < 0)
    #expect(!model.isLocked)
    #expect(model.action == nil)
    // And it names the node it was split out of.
    #expect(model.spawnedFrom.map(\.0.label) == ["Regra da cadeia"])
}

@MainActor
@Test func onlyAnUnknownNodeIsLocked() {
    #expect(drawer(.unknown).isLocked)
    for state: NodeState in [.frontier, .learning, .shaky, .mastered, .gap] {
        #expect(!drawer(state).isLocked)
    }
}

@MainActor
@Test func theRailMarksWhatIsDoneAndWhatIsAhead() {
    let rows = drawer(.learning, done: [.consume]).rows
    #expect(rows.map(\.phase) == ladder)
    #expect(rows.filter(\.done).map(\.phase) == [.consume])
    #expect(rows.first(where: \.isCurrent)?.phase == .explain)
    #expect(rows.filter(\.isAhead).map(\.phase) == [.perform, .retain])
}

@MainActor
@Test func theNudgeIsDroppedWhenTheStateMovesUnderIt() {
    let model = drawer(.frontier)
    model.pendingSkip = .perform
    #expect(model.pendingSkip == .perform)
    #expect(model.prove() == .perform)
    // The node is Learning now — a question about skipping the Perform it was
    // just sent to is a question about nothing.
    #expect(model.pendingSkip == nil)
}

/// The rail reads the ledger, not the position: a phase closed out of order
/// is ticked, and tapping it is a redo, never a skip.
@MainActor
@Test func theRailTicksWhatWasFinishedEvenOutOfOrder() {
    let model = drawer(.learning, done: [.explain])
    let rows = model.rows
    #expect(rows.filter(\.done).map(\.phase) == [.explain])
    #expect(rows.first(where: \.isCurrent)?.phase == .consume)
    #expect(model.action == .consume)
    #expect(!rows.first { $0.phase == .explain }!.isAhead)
    #expect(rows.first { $0.phase == .perform }!.isAhead)
}
