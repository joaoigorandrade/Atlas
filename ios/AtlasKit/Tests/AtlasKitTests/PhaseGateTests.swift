import Foundation
import Testing
@testable import AtlasKit

/// What the one ladder measures (docs/PLAN-FLOW.md): Consume → Explain →
/// Perform → Retain, the gate each phase sets, and the ledger state is derived
/// from. Each phase grades something no other one does; these pin that clause.

@Test func theLadderIsTheFourPhasesInOrder() {
    #expect(ladder == [.consume, .explain, .perform, .retain])
    #expect(planGates(ladder) == [.consume, .explain, .perform])
    // Perform proves the node; Explain never does.
    #expect(proofGate(ladder) == .perform)
    #expect(lastGate([.consume, .explain, .retain]) == .consume)
    // Every node runs it, whatever its stored plan says.
    let old = ConceptNode(id: "n", label: "N", phasePlan: [.consume, .retain])
    #expect(old.plan == ladder)
}

@Test func theLedgerDerivesStateAndAChallengeCreditsTheLadder() {
    #expect(stateFromPlan(ladder, []) == .unknown)
    #expect(stateFromPlan(ladder, [], started: true) == .learning)
    #expect(stateFromPlan(ladder, [.consume, .explain]) == .learning)
    // Retain never gates: a passed Perform is learned.
    #expect(stateFromPlan(ladder, [.consume, .explain, .perform]) == .mastered)
    #expect(stateFromPlan(ladder, [.consume, .explain, .perform], shaky: .reviewMiss) == .shaky)
    // "Já sei isso": a cold Perform pass credits every gate before it.
    #expect(ledgerAfter(ladder, [], .perform, challenged: true) == [.consume, .explain, .perform])
    #expect(ledgerAfter(ladder, [.consume], .perform, challenged: false) == [.consume, .perform])
    // The CTA opens the first rung still owed, never Retain.
    #expect(primaryPhase(ladder, [.consume], state: .learning) == .explain)
    #expect(primaryPhase(ladder, planGates(ladder), state: .mastered) == nil)
    #expect(primaryPhase(ladder, planGates(ladder), state: .shaky) == .perform)
}

// MARK: - Perform · execution

private func runCase(_ steps: [(id: String, loadBearing: Bool)]) -> PerformContent {
    let rows = steps.map {
        """
        {"id":"\($0.id)","step":"s","mustShow":["m"],"loadBearing":\($0.loadBearing)}
        """
    }
    let json = """
    {"nodeId":"n","nodeLabel":"N","task":"o caso","scaffold":"empurrão",
     "steps":[\(rows.joined(separator: ","))]}
    """
    return try! JSONDecoder().decode(PerformContent.self, from: Data(json.utf8))
}

@Test func performFailsOnlyOnAWrongStep() {
    let content = runCase([("a", true), ("b", true), ("c", true), ("d", false)])

    // Right, with a step that is not load-bearing left out: passes.
    var thin = PerformSession(nodeId: "n")
    thin.ran = ["a": .good, "b": .good, "c": .good]
    thin.reported = true
    #expect(thin.passed(content))
    #expect(thin.skipped(content).map(\.id) == ["d"])

    // A load-bearing step left out fails: everything after it rests on it.
    var hollow = PerformSession(nodeId: "n")
    hollow.ran = ["a": .good, "b": .good, "d": .good]
    hollow.reported = true
    #expect(!hollow.passed(content))

    // One wrong result fails the run however much of the rest was right.
    var broken = PerformSession(nodeId: "n")
    broken.ran = ["a": .good, "b": .confused, "c": .good, "d": .good]
    broken.reported = true
    #expect(!broken.passed(content))
    #expect(broken.broken(content).map(\.id) == ["b"])

    // Three left out is too little of a run.
    var missing = PerformSession(nodeId: "n")
    missing.ran = ["a": .good]
    missing.reported = true
    #expect(!missing.passed(content))
}

// MARK: - Explain · explanation design

private let explanation = try! JSONDecoder().decode(ExplainContent.self, from: Data("""
{"nodeId":"n","nodeLabel":"N","problem":"p","analogy":{"text":"a","breaks":"b"},
 "order":["1","2","3"],"misconception":{"belief":"m","tempting":"t"},
 "checkBack":{"question":"q","rightAnswer":"r"},
 "listener":{"says":"s","replies":[
   {"label":"x","correct":false,"why":"w"},
   {"label":"y","correct":true,"why":"w"},
   {"label":"z","correct":false,"why":"w"}]}}
""".utf8))

@Test func explainHoldsTheCheckUntilTheModelIsShownThenTeachesAMiss() {
    var session = ExplainSession(nodeId: "n")
    // The check waits on all five cards.
    session.pick(1, explanation)
    #expect(!session.done && session.picked == nil)
    for _ in ExplainCard.allCases { session.reveal() }
    #expect(session.checking && session.revealed == ExplainCard.allCases.count)
    // A miss is taught and ruled out, never a second try…
    session.pick(0, explanation)
    #expect(!session.passed && session.tried == [0])
    session.pick(0, explanation)
    #expect(session.tried == [0])
    // …and the gate is finding the reply, however many tries it took.
    session.pick(1, explanation)
    #expect(session.passed)
}
