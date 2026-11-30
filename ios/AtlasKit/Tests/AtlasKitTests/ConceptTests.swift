import Foundation
import Testing
@testable import AtlasKit

/// Frontier derivation is the one rule every surface reads through, so it is the
/// one thing worth a test: an unknown node unlocks only when every solid
/// prerequisite is learned, gap nodes never unlock, and dashed edges never lock.
@Test func frontierIsDerivedFromPrerequisites() {
    let graph = ConceptGraph(
        nodes: [
            ConceptNode(id: "a", label: "Derivada"),
            ConceptNode(id: "b", label: "Composição"),
            ConceptNode(id: "c", label: "Regra da cadeia"),
            ConceptNode(id: "g", label: "Lacuna", gap: true),
        ],
        edges: [ConceptEdge("a", "c"), ConceptEdge("b", "c"), ConceptEdge("c", "g", dashed: true)]
    )

    // One prerequisite short: c stays locked, a and b are the frontier.
    var shown = displayStates(["a": .mastered], graph)
    #expect(shown["c"] == .unknown)
    #expect(shown["b"] == .frontier)

    // Both met: c lights up. The gap node never does, dashed edge or not.
    shown = displayStates(["a": .mastered, "b": .shaky], graph)
    #expect(shown["c"] == .frontier)
    #expect(shown["g"] == .unknown)

    // A prerequisite still mid-pass is not met: `learning` is written on the
    // first check in the reading, and starting a concept must not unlock what
    // builds on it.
    shown = displayStates(["a": .mastered, "b": .learning], graph)
    #expect(shown["c"] == .unknown)

    // Stored progress always wins over derivation.
    shown = displayStates(["a": .mastered, "b": .mastered, "c": .learning], graph)
    #expect(shown["c"] == .learning)
}

/// A gap node keeps its own colour once its parent is learned — the dashed edge
/// never unlocks it, and `.gap` is stored, so derivation must leave it alone.
@Test func gapNodesKeepTheirState() {
    let graph = ConceptGraph(
        nodes: [ConceptNode(id: "a", label: "Derivada"), ConceptNode(id: "g", label: "Lacuna", gap: true)],
        edges: [ConceptEdge("a", "g", dashed: true)]
    )
    #expect(displayStates(["a": .mastered, "g": .gap], graph)["g"] == .gap)
}

/// The frontier's order — `orderedFrontier`: whatever unlocks the most first,
/// then left to right.
@Test func frontierIsOrderedByWhatItUnlocks() {
    // `deep` unlocks two concepts; `wide` unlocks none but is drawn first.
    let graph = ConceptGraph(
        nodes: [
            ConceptNode(id: "wide", label: "Solta", x: 0),
            ConceptNode(id: "deep", label: "Profunda", x: 10),
            ConceptNode(id: "c1", label: "Um", x: 20),
            ConceptNode(id: "c2", label: "Dois", x: 30),
        ],
        edges: [ConceptEdge("deep", "c1"), ConceptEdge("c1", "c2")]
    )
    let shown = displayStates([:], graph)
    #expect(orderedFrontier(shown, graph).map(\.id) == ["deep", "wide"])
}

/// The inversion: state is *derived* from the record of finished phases.
@Test func stateIsDerivedFromTheLedger() {
    #expect(stateFromPlan(ladder, []) == .unknown)
    // Begun and nothing finished is real progress.
    #expect(stateFromPlan(ladder, [], started: true) == .learning)
    #expect(stateFromPlan(ladder, [.consume]) == .learning)
    // Every *gate* done is Mastered. Retain is weeks of review, not a gate.
    let gates = planGates(ladder)
    #expect(stateFromPlan(ladder, gates) == .mastered)
    #expect(!gates.contains(.retain))
    // A reason on the node holds it Shaky however full the ledger is.
    #expect(stateFromPlan(ladder, gates, shaky: .reviewMiss) == .shaky)
}

/// The rung a node is on, and the one its CTA opens. A Shaky node is owed its
/// proof gate again.
@Test func theOwedPhaseFollowsTheLadder() {
    let plan = ConceptNode(id: "p", label: "Procedimento", kind: .procedure).plan
    #expect(primaryPhase(plan, [], state: .unknown) == .consume)
    #expect(primaryPhase(plan, [.consume], state: .learning) == .explain)
    #expect(primaryPhase(plan, [.consume, .explain], state: .learning) == .perform)
    #expect(primaryPhase(plan, planGates(plan), state: .shaky) == .perform)
    // Nothing left to open: the CTA is the review queue.
    #expect(primaryPhase(plan, planGates(plan), state: .mastered) == nil)

    #expect(phaseIndex(plan, [], state: .unknown) == -1)
    #expect(phaseIndex(plan, [.consume], state: .learning) == 1)
    // Mastered alone does not grant Retido ✓ — a real review does.
    #expect(phaseIndex(plan, planGates(plan), state: .mastered) == plan.count - 1)
    #expect(phaseIndex(plan, planGates(plan), state: .mastered, reviewed: true) == plan.count)
}

/// A phase earns its place by extracting a signal no other phase can.
@Test func noTwoPhasesClaimTheSameSignal() {
    let signals = Phase.allCases.map(\.signal)
    #expect(Set(signals).count == signals.count)
}

/// A client one release behind can be handed a kind or a rung it does not
/// know. Neither may refuse the map — and every node runs the ladder anyway.
@Test func anUnknownPlanDegradesRatherThanThrows() throws {
    let wire = """
    {"id":"n","label":"N","kind":"telepathy","phasePlan":["consume","socratic","retain"]}
    """
    let node = try JSONDecoder().decode(ConceptNode.self, from: Data(wire.utf8))
    #expect(node.kind == .concept)
    #expect(node.phasePlan == [.consume, .retain])
    #expect(node.plan == ladder)
}

/// The teaching boundary: every ancestor is prior, everything else on the map
/// is somebody else's pass. `tests/conceptBoundary.test.ts` pins the same shape
/// on the web — a direct-prereqs-only answer re-teaches two columns back and
/// wanders into the next concept.
@Test func theBoundaryIsEveryAncestorAgainstEverythingElse() {
    let graph = ConceptGraph(
        nodes: [
            ConceptNode(id: "a", label: "A"), ConceptNode(id: "b", label: "B"),
            ConceptNode(id: "c", label: "C"), ConceptNode(id: "d", label: "D"),
            ConceptNode(id: "g", label: "G", gap: true),
        ],
        edges: [ConceptEdge("a", "b"), ConceptEdge("b", "c"), ConceptEdge("c", "g", dashed: true)]
    )
    let boundary = graph.boundary(of: "c")
    // "a" is two hops back and still prior — the direct-prereq answer missed it.
    #expect(boundary.prior == ["A", "B"])
    // "d" is on nobody's path to "c" and belongs to its own pass; the gap node
    // is in neither list, or two learners on this topic stop sharing a cache row.
    #expect(boundary.later == ["D"])
    #expect(graph.boundary(of: "a").prior.isEmpty)
    #expect(graph.boundary(of: "a").later == ["B", "C", "D"])
}

/// The cell prices the ladder — `minutesLeft` in `replan.ts`.
@Test func theCellPricesTheLadder() {
    var node = ConceptNode(id: "a", label: "A", kind: .concept, domain: .general)
    // Core · medium: the 35-minute budget beats the ladder's 24 phase-minutes.
    #expect(node.minutesLeft([]) == 35)
    #expect(node.minutesLeft([.consume]) == 20)
    node.difficulty = .hard
    #expect(node.minutesLeft([]) == 50)
    node.importance = .peripheral
    #expect(node.minutesLeft([]) == 6)
}
