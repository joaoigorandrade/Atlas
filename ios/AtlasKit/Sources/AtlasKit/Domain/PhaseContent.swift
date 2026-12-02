import Foundation
import SwiftUI

// What Consume and the judges decode off `/api/generate`. Mirrors the parts of
// `lib/curriculum/{consume,perform}.ts` a screen
// actually renders — a field nothing draws is a field that can't drift, so it
// isn't declared here. Unknown keys are ignored by `Codable`, which is what
// makes that safe.

// MARK: - Consume (screen 14)

/// The four lenses under a section. Tapping one opens a model view over the
/// section — the same material walked through a beat at a time.
public enum AltKey: String, Codable, Sendable, CaseIterable, Identifiable {
    public var id: String { rawValue }

    case simpler, example, analogy, deeper

    var label: LocalizedStringKey {
        switch self {
        case .simpler: "Mais simples"
        case .example: "Exemplo"
        case .analogy: "Analogia"
        case .deeper: "Mais detalhe"
        }
    }

    /// What the lens promises, said before the beats land — the sheet is opened
    /// by someone who is stuck, and a spinner over a bare title tells them
    /// nothing about what is coming. Mirrors `lensNote`.
    var note: LocalizedStringKey {
        switch self {
        case .simpler: "A mesma ideia, reduzida à forma mais simples."
        case .example: "Um segundo caso resolvido, um passo por vez."
        case .analogy: "Algo que você já entende, mapeado sobre isto."
        case .deeper: "A camada rigorosa por baixo da leitura."
        }
    }
}

/// A worked example, rendered inline under the prose.
public struct ConsumeExample: Decodable, Sendable {
    public let title: String
    public let steps: [String]
    /// The pass's hint for the example's figure, when it wrote one.
    public let visual: String?
}

/// A schematic figure: labelled boxes wired by directed arrows.
public struct ConsumeFigure: Decodable, Sendable {
    public struct Node: Decodable, Sendable, Identifiable { public let id: String; public let label: String }
    public struct Edge: Decodable, Sendable {
        public let from: String
        public let to: String
        /// Three words at most, and the prompt asks for it — so it is drawn on
        /// the arrow rather than generated, paid for and thrown away.
        public let label: String?

        public init(from: String, to: String, label: String? = nil) {
            self.from = from
            self.to = to
            self.label = label
        }
    }
    public let nodes: [Node]
    public let edges: [Edge]
}

/// Longest-path layer per figure node. Cycle-safe — the relaxation is capped at
/// the node count — so a model-authored loop can't hang the renderer. Mirrors
/// `figureLayers` in `lib/curriculum/consume.ts`.
public func figureLayers(_ figure: ConsumeFigure) -> [String: Int] {
    var layer = Dictionary(uniqueKeysWithValues: figure.nodes.map { ($0.id, 0) })
    for _ in figure.nodes.indices {
        var moved = false
        for edge in figure.edges {
            let want = (layer[edge.from] ?? 0) + 1
            if want > (layer[edge.to] ?? 0), layer[edge.to] != nil {
                layer[edge.to] = want
                moved = true
            }
        }
        if !moved { break }
    }
    return layer
}

/// The comprehension check that closes a section. Continue is gated on it.
public struct ConsumePrediction: Decodable, Sendable {
    public struct Option: Decodable, Sendable { public let label: String; public let correct: Bool }
    public let q: String
    public let opts: [Option]
    public let right: String
    public let wrong: String

    /// A check the learner can actually get right, or nil.
    ///
    /// The server refuses to write anything else (`validatePrediction`), but a
    /// row cached before that validator existed is still served: a check with
    /// no correct option is a gate that never opens, on a screen whose only
    /// exit is the back arrow. An unusable check leaves the section ungated,
    /// exactly like the pre-check content the model type already tolerates.
    var usable: ConsumePrediction? {
        opts.count >= 2 && opts.filter(\.correct).count == 1 ? self : nil
    }
}

/// How many sections a reading pass may run to — the mirror of
/// `CONSUME_SECTION_BOUNDS` (`lib/curriculum/consume.ts`).
///
/// It is the half that says when a pass is *finished*. Without it a stream that died
/// after one section was indistinguishable from a concept that only needed
/// one, so a truncated reading was cached, uploaded and re-served as a whole
/// pass — see `WarmCache.fill(_:atLeast:live:)`.
public enum ConsumeSectionBounds {
    public static let min = 2
    public static let max = 6
}

public struct ConsumeChunk: Decodable, Sendable, Identifiable {
    /// A key term pre-taught before the paragraph that first uses it.
    public struct Term: Decodable, Sendable { public let t: String; public let d: String }

    public let id: String
    /// Segment label, e.g. "1 · O que é".
    public let kicker: String
    /// The section's pre-taught terms — a pill each, its definition on tap.
    public let terms: [Term]
    /// The explanation itself — several paragraphs, on screen the moment the
    /// section is.
    public let body: [String]
    public let example: ConsumeExample?
    public let takeaway: String
    /// Further reading, when the model had an honest work to name.
    public let cite: String?
    public let diagram: String?
    public let figure: ConsumeFigure?
    /// The model's own question about this section — the "not sure what to
    /// ask?" seed under "Ask about this".
    public let ask: String?
    /// Absent on sections cached before checks existed, and on sections whose
    /// check came back unanswerable — both stay ungated rather than deadlocked.
    public var check: ConsumePrediction? { written?.usable }

    /// The check as the model wrote it. Read through `check`, which is the only
    /// thing the screen gates on.
    private let written: ConsumePrediction?

    /// The section is finished. A section still being written arrives as a
    /// redraw of its own slot — the kicker and the paragraphs so far, nothing
    /// past them (`draftConsumeSection`) — and the empty `takeaway` is what
    /// says so: every validated section carries one, so no flag has to ride
    /// along on the wire or through the shared cache.
    ///
    /// Everything that acts on a section reads this: a draft gates nothing,
    /// is not spoken, and is not counted as a section the reading has.
    public var settled: Bool { !takeaway.isEmpty }

    /// The section as plain text — `sectionText` on the web, less the terms.
    /// What the card factory reads.
    var text: String {
        (body + (example.map { [$0.title] + $0.steps } ?? []) + [takeaway])
            .filter { !$0.isEmpty }.joined(separator: "\n\n")
    }

    private enum CodingKeys: String, CodingKey {
        case id, kicker, terms, body, example, takeaway, cite, diagram, figure, ask
        case written = "check"
    }

    /// The kicker without its "2 · " counter — `sectionName`.
    public var name: String {
        kicker.replacing(/^\s*\d+\s*·\s*/, with: "")
    }

    /// Lenient on purpose: a redraw of a section mid-sentence is missing every
    /// field the model has not reached yet, and the synthesized decode threw on
    /// it — which dropped the frame and left the learner on a placeholder until
    /// the whole section had landed. What the server validated is unaffected: a
    /// complete section always carries all of these.
    public init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        kicker = try c.decodeIfPresent(String.self, forKey: .kicker) ?? ""
        terms = (try? c.decodeIfPresent([Term].self, forKey: .terms)) ?? []
        body = try c.decodeIfPresent([String].self, forKey: .body) ?? []
        example = try c.decodeIfPresent(ConsumeExample.self, forKey: .example)
        takeaway = try c.decodeIfPresent(String.self, forKey: .takeaway) ?? ""
        cite = try c.decodeIfPresent(String.self, forKey: .cite)
        diagram = try c.decodeIfPresent(String.self, forKey: .diagram)
        figure = try c.decodeIfPresent(ConsumeFigure.self, forKey: .figure)
        ask = try? c.decodeIfPresent(String.self, forKey: .ask)
        written = try c.decodeIfPresent(ConsumePrediction.self, forKey: .written)
    }
}

/// One beat of a model view — revealed in turn, never all at once.
///
/// Both halves are optional on the wire because a beat is written label-first:
/// a redraw carrying a label and no prose yet is exactly what the lens sheet is
/// meant to paint rather than sit blank through.
public struct ConsumeModelBeat: Decodable, Sendable {
    public let label: String
    public let text: String

    public init(label: String, text: String) {
        self.label = label
        self.text = text
    }

    public init(from decoder: any Decoder) throws {
        let fields = try decoder.container(keyedBy: CodingKeys.self)
        label = try fields.decodeIfPresent(String.self, forKey: .label) ?? ""
        text = try fields.decodeIfPresent(String.self, forKey: .text) ?? ""
    }

    private enum CodingKeys: String, CodingKey { case label, text }
}

// MARK: - Judging

/// A beat's verdict: explained, hand-waved, or wrong. The judge's own three
/// words, and the one vocabulary the report, the map write-back and the saved
/// pass all speak.
public enum TeachVerdict: String, Codable, Sendable {
    case good, skipped, confused

    /// Green explained it, grey skipped it, red got it wrong — `VERDICT_COLOR`.
    public var color: Color {
        switch self {
        case .good: NodeState.mastered.color
        case .confused: NodeState.gap.color
        case .skipped: NodeState.unknown.color
        }
    }

    /// The verdict in words (`verdictLabel` in perform.ts). Colour alone is
    /// invisible to VoiceOver and indistinguishable to a colour-blind learner.
    public var label: String {
        switch self {
        case .good: String(localized: "Feito certo")
        case .confused: String(localized: "Errado")
        case .skipped: String(localized: "Pulado")
        }
    }

    /// A row still owed.
    public var isGap: Bool { self != .good }
}

/// A rubric verdict — `judge` mode `perform` and `recall` both answer in this
/// shape (`judgeRecall`, which grades a review card's typed answer).
public struct RubricJudgement: Decodable, Sendable {
    public struct Row: Decodable, Sendable {
        public let i: Int
        /// `good` · `skipped` · `confused`.
        public let verdict: String
        public let quote: String?
    }
    public let verdicts: [Row]
    public let response: String
    /// Terms they used but never unpacked.
    public let jargon: [String]?
}
