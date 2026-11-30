import Foundation

// The spine: one ranked inventory per concept-level — the port of
// `lib/curriculum/spine.ts` (docs/PLAN-FLOW.md §2). Generated once per
// concept-level by the server and stamped into every phase job there, so no
// client generates it or carries it in a request body. It is data, not an
// engine: each phase keeps its own reducer, shape and grader. The ids are what
// a card trace, a learner signal and an exam result name.

/// A key idea: something that must be known. Ids `K1`….
public struct SpineIdea: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let text: String
    /// Why it matters — what breaks without it.
    public let why: String
}

/// A most-used real situation, ranked by how often a practitioner meets it. Ids `C1`….
public struct SpineCase: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let situation: String
    /// 1 = most common.
    public let frequency: Int
}

/// A boundary where the rule bends or fails. Ids `E1`….
public struct SpineEdge: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let condition: String
    public let whatChanges: String
}

/// A misconception, commonest first. Ids `M1`….
public struct SpineTrap: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let belief: String
    /// Why it is tempting — what the right reply must go after.
    public let tempting: String
    public let fix: String
}

public struct SpineTerm: Codable, Sendable, Hashable {
    public let term: String
    public let meaning: String
    /// The symbol or method name every phase must reuse verbatim.
    public let notation: String?
}

public struct Spine: Codable, Sendable, Hashable {
    public let nodeId: String
    /// 1 for the concept itself, 2-3 for a deeper level.
    public let level: Int
    public let ideas: [SpineIdea]
    public let cases: [SpineCase]
    public let edges: [SpineEdge]
    public let traps: [SpineTrap]
    public let terms: [SpineTerm]

    /// Every spine item id, in K / C / E / M order — what coverage is checked over.
    public var ids: [String] {
        ideas.map(\.id) + cases.map(\.id) + edges.map(\.id) + traps.map(\.id)
    }
}

/// The card forms the deck writes (§5). Unknown forms read as nil on a card
/// rather than failing it — a newer server's form must not drop a deck.
public enum CardFormat: String, Codable, Sendable, CaseIterable {
    case cloze, qa, reversed, figure, step, contrast
}

/// One learner signal, tagged by spine id — what the exam weights and the
/// personal cards are drafted from. Lands in `phase_attempts.detail`.
public struct SpineSignal: Codable, Sendable, Hashable {
    public enum Source: String, Codable, Sendable { case consume, explain, perform, retain, exam }
    public let phase: Source
    public let spine: [String]
    public let passed: Bool
}
