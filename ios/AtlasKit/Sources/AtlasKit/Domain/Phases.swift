import SwiftUI

// The phase catalogue: the one ladder every node runs. The port of
// `lib/curriculum/phases.ts` (docs/PLAN-FLOW.md) — there used to be sixteen
// phases chosen per kind × domain × cell; the pivot kept these four.
//
// State is derived from what the learner has finished on the ladder
// (`stateFromPlan`, in `Calibration.swift`), never stored as a literal.

/// What kind of thing a concept is — Merrill's component taxonomy, with Process
/// folded into Principle. It no longer picks the ladder; it shapes the
/// prompts (Perform's task form) and is part of every generation's cache key.
public enum NodeKind: String, Codable, Sendable, CaseIterable {
    case fact, concept, procedure, principle
}

/// A kind off the wire, or `concept` for anything this build does not know.
/// Never a throw: a map built by a newer server must still draw here.
public func asNodeKind(_ raw: String?) -> NodeKind {
    NodeKind(rawValue: raw ?? "") ?? .concept
}

/// Mirrors `NodeImportance` in `cells.ts`. Every node of the one flow is
/// `working`; the axis survives on old rows and in the cell budget.
public enum NodeImportance: String, Codable, Sendable, CaseIterable {
    case core, working, peripheral
}

/// How hard a concept is for a newcomer — drawn as relief beside the city.
/// Mirrors `NodeDifficulty`; unknown reads as `medium`.
public enum NodeDifficulty: String, Codable, Sendable, CaseIterable {
    case easy, medium, hard
}

/// The four phases, in ladder order. The raw values are the web's `PhaseId` —
/// what `phases_done` and `phase_plan` carry — and not the product label,
/// which is `label`. `retain` → "Retained" is the one place the two differ.
public enum Phase: String, Codable, CaseIterable, Sendable, Identifiable {
    case consume, explain, perform, retain
    public var id: String { rawValue }
}

/// The one ladder every node runs — `LADDER`.
public let ladder: [Phase] = Phase.allCases

public extension Phase {
    /// A phase's product label — English in both languages, by design.
    var label: String {
        switch self {
        case .consume: "Consume"
        case .explain: "Explain"
        case .perform: "Perform"
        case .retain: "Retained"
        }
    }

    /// The signal this phase extracts — `PHASE_DEFS[…].signal`.
    var signal: String {
        switch self {
        case .consume: "exposure"
        case .explain: "explanation design"
        case .perform: "execution under real conditions"
        case .retain: "durability"
        }
    }

    /// The generated kind this phase renders. Retain reads review cards, which
    /// are drafted per node rather than per phase, so it names none.
    var kind: String? { self == .retain ? nil : rawValue }

    /// The phase colour, carried by the CTA's tint and the header kicker only.
    var tint: Color {
        switch self {
        case .consume: Palette.accent
        case .explain: Palette.explainInk
        case .perform: Palette.performInk
        case .retain: NodeState.mastered.color
        }
    }

    /// What the phase asks the learner to do, in one line.
    var blurb: LocalizedStringKey {
        switch self {
        case .consume: "Ler a explicação, seção por seção"
        case .explain: "Ver como explicar isso a outra pessoa"
        case .perform: "Executar num caso real"
        case .retain: "Revisar no momento certo para não esquecer"
        }
    }

    /// The header kicker the design writes above the node's name.
    var kicker: LocalizedStringKey {
        switch self {
        case .consume: "Consume · leitura"
        case .explain: "Explain · como explicar"
        case .perform: "Perform · execução"
        case .retain: "Retido · revisão"
        }
    }

    /// The gentle push back when a learner taps a phase ahead of the one they
    /// are owed — `PHASE_SKIP_NUDGE_PT`, naming the phase being skipped.
    var skipNudge: LocalizedStringKey {
        switch self {
        case .consume: "Você ainda não leu isso — quer ler?"
        case .explain: "Você ainda não viu como explicar isso — quer ver?"
        case .perform: "Você ainda não executou isso num caso real — quer tentar?"
        case .retain: "Isso ainda não está na sua rotação de revisão — quer adicionar?"
        }
    }

    /// Rough minutes of focused work per phase — `PHASE_MINUTES` in `replan.ts`.
    /// Retain is the shared review queue, budgeted on its own.
    var minutes: Int {
        switch self {
        case .consume, .perform: 10
        case .explain: 4
        case .retain: 0
        }
    }
}

/// The phases of a plan that actually gate a node — everything but Retain,
/// which is closed by weeks of review history rather than by a session.
public func planGates(_ plan: [Phase]) -> [Phase] {
    plan.filter { $0 != .retain }
}

/// The gate that proves a concept cold — what "Já sei isso" opens. Mirrors
/// `proofGate`: the last gate, which is Perform on the ladder.
public func proofGate(_ plan: [Phase]) -> Phase {
    lastGate(plan) ?? .consume
}

/// The gate that proves a node last. Never Explain: it models an explanation
/// rather than proving anything. Mirrors `lastGate`.
public func lastGate(_ plan: [Phase]) -> Phase? {
    planGates(plan.filter { $0 != .explain }).last
}

/// The ledger after `phase` closes. Under a "prove it" challenge, passing the
/// proof gate credits every gate before it; otherwise the phase is appended.
/// Retain never enters the ledger. Mirrors `ledgerAfter` in `ledger.ts`, whose
/// earned-skip table (`CREDITS`) is empty on the one ladder.
public func ledgerAfter(_ plan: [Phase], _ prev: [Phase], _ phase: Phase, challenged: Bool) -> [Phase] {
    if challenged && phase == proofGate(plan) {
        return prev + planGates(plan).filter { !prev.contains($0) }
    }
    return prev.contains(phase) ? prev : prev + [phase]
}

/// Which phases each node has finished, in completion order — the record
/// mastery state is *derived* from.
public typealias PhasesDoneMap = [String: [Phase]]

public extension ConceptNode {
    /// The plan this node runs. Every node runs the one ladder — `phasePlan(node)`
    /// on the web ignores the stored column too, so a pre-pivot plan on an old
    /// row can never put a retired rung back.
    var plan: [Phase] { ladder }

    /// Minutes of work this node still owes: its cell's budget, in proportion
    /// to the gates it has not finished yet. Mirrors `minutesLeft` in `replan.ts`.
    func minutesLeft(_ done: [Phase]) -> Int {
        let gates = planGates(plan)
        let whole = gates.reduce(0) { $0 + $1.minutes }
        guard whole > 0 else { return 0 }
        let owed = gates.filter { !done.contains($0) }.reduce(0) { $0 + $1.minutes }
        let budget = cellBudget(importance ?? .core, difficulty ?? .medium)
        let share = Double(budget * owed) / Double(whole)
        // `DIFFICULTY_PACE`: a core node never promises less than its phases take.
        let pace: Double = switch difficulty ?? .medium {
        case .easy: 0.75
        case .medium: 1
        case .hard: 1.25
        }
        let floor = (importance ?? .core) == .core ? Double(owed) * pace : 0
        return Int(max(share, floor).rounded())
    }
}

/// Does closing `phase` finish this node's gates? The closing copy has to say
/// whether the concept is now learned or still owes an earlier rung.
public func lastGateMasters(_ node: ConceptNode, _ done: [Phase], closing phase: Phase) -> Bool {
    planGates(node.plan).allSatisfy { $0 == phase || done.contains($0) }
}
