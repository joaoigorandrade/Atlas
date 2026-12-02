import Foundation
import SwiftUI

// Screen 19 — the daily queue. Mirrors the parts of `lib/curriculum/retain.ts`
// and `lib/fsrs.ts` the surface actually needs: the card, the scheduler that
// gives the grade buttons their real intervals, and the pass over the deck.

/// The three card kinds — review isn't only fill-in-the-blank. Colours echo the
/// phase that drafts each one (recall = learning, why = Connect, apply = Crisol).
public enum ReviewCardType: String, Codable, Sendable {
    case recall, why, apply

    var label: LocalizedStringKey {
        switch self {
        case .recall: "Recordar"
        case .why: "Explicar por quê"
        case .apply: "Aplicação"
        }
    }

    var tint: Color {
        switch self {
        case .recall: NodeState.learning.color
        case .why: Palette.connectInk
        case .apply: Palette.crucibleInk
        }
    }
}

/// The FSRS grade after the flip — it sets the next interval. `again` shows
/// the card's re-explanation; it never marks the concept Shaky (PLAN-FLOW §5).
public enum ReviewGrade: String, CaseIterable, Sendable, Identifiable {
    case again, hard, good, easy
    public var id: String { rawValue }

    var label: LocalizedStringKey {
        switch self {
        case .again: "De novo"
        case .hard: "Difícil"
        case .good: "Bom"
        case .easy: "Fácil"
        }
    }

    var tint: Color {
        switch self {
        case .again: NodeState.gap.color
        case .hard: NodeState.shaky.color
        case .good: NodeState.learning.color
        case .easy: NodeState.mastered.color
        }
    }

    /// First-try performance, as the calibration curve reads it. Same numbers
    /// as `GRADE_REAL` in `useSpiral.ts` — the two clients plot one scale.
    var real: Int {
        switch self {
        case .again: 25
        case .hard: 55
        case .good: 75
        case .easy: 95
        }
    }
}

/// One card in today's deck, as the server sends it.
///
/// `fsrs` here is the four interval labels — what "Bom" would actually
/// schedule, in days or months — not scheduler state. They arrive with the card
/// because the scheduler runs in one place: `lib/fsrs.ts`, which the browser
/// calls locally and this client reaches through `/api/v1/…/review`. Computing
/// them here instead would mean a second implementation of FSRS, which is
/// exactly what the hand-rolled SM-2 that used to live in this file was — and
/// why a card graded on the phone showed a different due date in a browser.
public struct ReviewCard: Codable, Sendable, Identifiable {
    public let id: String
    public let type: ReviewCardType
    /// Which pass auto-generated it — the provenance line ("de Connect").
    public let source: String
    /// The node this card keeps alive. A miss re-explains inline and links back
    /// to the section (`section`); it no longer touches the node's state.
    public let node: String
    public let cloze: [String]?
    public let answer: String?
    public let front: String?
    public let back: String
    /// The 30-second re-explanation shown right there when it is missed.
    public let reExplain: String?
    /// Grade → the interval it schedules, already worded. Absent on a card that
    /// arrived from somewhere other than the deck endpoint.
    public let fsrs: [String: String]?
    // The card's trace (`CardTrace` in `spine.ts`) — optional, since every card
    // written before the pivot has none.
    /// The Consume section id — the target of the "rever" link.
    public var section: String? = nil
    /// The section's atom ids (`s2.a3`) this card covers.
    public var atoms: [String]? = nil
    /// The spine ids those atoms carry.
    public var spine: [String]? = nil
    /// Raw, so a form this build does not know drops the form, not the card.
    public var format: String? = nil
    /// The other side of a reversed pair — never dealt the same day.
    public var siblingOf: String? = nil
    /// Anki's queue the deck dealt it from — `new`, `learning` or `review`
    /// (`queueOf` in `lib/fsrs.ts`); the counts above the card.
    public var queue: String? = nil
    /// The saved "Explicar · aparte rápido" — see `StoredCard.explain`.
    public var explain: CardExplanation? = nil

    public var cardFormat: CardFormat? { format.flatMap(CardFormat.init(rawValue:)) }

    /// The honest label for a grade button. Falls back to nothing rather than
    /// to a guess: a made-up interval is worse than no interval.
    func label(for grade: ReviewGrade) -> String? { fsrs?[grade.rawValue] }
}

/// "Explicar · aparte rápido" on one turned card: the idea it turns on, then
/// the reasoning from question to answer (`kind: "cardExplain"`,
/// `lib/cardExplain.ts`). Written once, then saved on the card.
public struct CardExplanation: Codable, Sendable, Equatable {
    public let gist: String
    public let steps: [String]
}

/// What the deck endpoint answers with: today's cards, budgeted to the daily
/// target, plus the retention forecast the screen's three rows read.
public struct RetainContent: Decodable, Sendable {
    public let budgetMin: Int
    public let cards: [ReviewCard]
    /// Absent on the draft, because two endpoints answer in this shape and
    /// only one of them carries it: `/api/v1/…/review` builds the forecast from
    /// real due dates, while the card *factory* at `/api/generate` deliberately
    /// does not (`lib/server/generate/retain.ts`). Requiring it here made every
    /// draft fail to decode — silently, since the draft path treats a decode
    /// failure as "no cards" — and the Review tab could never fill.
    public let forecast: [ForecastRow]?
    /// Due cards the budget could not fit today. Nil on the draft, for the same
    /// reason `forecast` is: only the deck endpoint budgets a queue. A spent
    /// budget and a clear queue are different sentences, and Review used to
    /// read an empty deck as the second one either way.
    public let remaining: Int?

    public struct ForecastRow: Decodable, Sendable, Identifiable {
        public let label: String
        public let count: String
        public let sub: String
        public let tone: String
        public var id: String { label }

        /// The rail beside each row. Same three tones the browser paints —
        /// `FORECAST_COLOR` in `lib/curriculum/retain.ts`.
        var tint: Color {
            switch tone {
            case "solid": NodeState.mastered.color
            case "soft": NodeState.shaky.color
            default: Palette.accent
            }
        }
    }
}

/// How many nodes one card-draft covers — `RETAIN_DRAFT_NODES` on the web.
/// The factory writes about one card per node and is capped there, so asking it
/// to cover more nodes than this drops the surplus silently.
public let retainDraftNodes = 8

/// Roughly how long one card takes — the queue is budgeted in minutes against
/// the daily target, never framed as a wall of cards.
public let cardMinutes = 1.5
