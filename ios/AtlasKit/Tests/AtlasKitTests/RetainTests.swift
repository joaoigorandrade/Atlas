import Foundation
import Testing
@testable import AtlasKit

/// What Review writes. Layout is layout; these are the parts that lie to the
/// learner if they drift: the alive-loop a miss opens, and the review history
/// that finally earns Retained.
///
/// The scheduler itself is deliberately not tested here any more — it does not
/// live here. This client used to carry a hand-rolled SM-2 while the browser
/// used FSRS, so the same card had two different due dates depending on which
/// screen graded it; the scheduling now happens in one place (`lib/fsrs.ts`) and
/// the interval on each grade button arrives with the card.

@MainActor private func store(_ states: StateMap = ["lat": .mastered]) -> AtlasStore {
    AtlasStore(
        api: AtlasAPI(baseURL: URL(string: "https://atlas.test")!),
        auth: AtlasAuth(),
        graph: ConceptGraph(nodes: [ConceptNode(id: "lat", label: "Limites laterais")]),
        states: states,
        subject: "Cálculo I"
    )
}

private func card(_ id: String = "c1", node: String = "lat") -> ReviewCard {
    ReviewCard(id: id, type: .recall, source: "de Connect", node: node,
               cloze: ["Um limite existe quando ", " coincidem."], answer: "os laterais",
               front: nil, back: "os limites laterais coincidem",
               reExplain: "Os dois lados discordam.",
               fsrs: ["again": "<1 d", "hard": "1 d", "good": "3 d", "easy": "6 d"])
}

@Test func everyGradeButtonCarriesTheIntervalItSchedules() {
    // The numbers come from the server, computed by the same scheduler that
    // will apply them. What this checks is that the phone shows them rather
    // than deriving its own — a button reading "3 d" over a card the server
    // will move by ten is the exact lie the SM-2 port used to tell.
    let deck = card()
    #expect(ReviewGrade.allCases.allSatisfy { deck.label(for: $0) != nil })
    #expect(deck.label(for: .good) == "3 d")
    // A card that arrived from anywhere but the deck endpoint shows the grade
    // alone. No interval is better than a made-up one.
    let minted = ReviewCard(id: "c2", type: .why, source: "Connect", node: "lat",
                            cloze: nil, answer: nil, front: "Por quê?", back: "Porque.",
                            reExplain: nil, fsrs: nil)
    #expect(minted.label(for: .good) == nil)
}

@MainActor
@Test func aCardIsOnlyGradedOnceItHasBeenTurnedOver() {
    let owner = store()
    let review = ReviewViewModel(store: owner, deck: [card()])

    // Nothing is graded before the card is flipped.
    review.grade(.good)
    #expect(review.results.isEmpty)
    #expect(review.stage == .question)

    review.flip()
    #expect(review.stage == .reveal)
    review.grade(.good)
    #expect(review.results[0] == .good)
}

@MainActor
@Test func aMissReExplainsAndNeverTouchesTheMap() {
    let owner = store()
    let review = ReviewViewModel(store: owner, deck: [card()])
    review.flip(sure: 2)
    review.grade(.again)

    // PLAN-FLOW §5: the fail stage re-explains and links back to the reading;
    // the node stays as it was. The confidence tap is read against the miss.
    #expect(review.stage == .failed)
    #expect(owner.states["lat"] == .mastered)
    #expect(owner.calib.first?.felt == 90)
    #expect(owner.calib.first?.real == 0)
}

@MainActor
@Test func aSuspendedCardLeavesThePassWithEveryLaterCopy() {
    let owner = store()
    let review = ReviewViewModel(store: owner, deck: [card("c1"), card("c2"), card("c1")])
    review.suspend()
    #expect(review.deck.map(\.id) == ["c1", "c2"])
    #expect(review.index == 1)
    #expect(review.results.isEmpty)
}

/// A stored card last reviewed `days` ago — what `earnsRetained` measures.
private func seen(_ days: Double, id: String = "c1") -> StoredCard {
    let at = ISO8601DateFormatter().string(from: Date().addingTimeInterval(-days * 86_400))
    return StoredCard(id: id, nodeId: "lat", type: .recall, source: "de Connect", back: "",
                      fsrs: .object(["last_review": .string(at), "reps": .number(1)]))
}

@MainActor
@Test func aGoodOnACardSeenThisWeekEarnsNothing() {
    // Retido ✓ is durability: a Good on a card that has not survived
    // `retainedMinDays` unseen says nothing about weeks.
    let owner = store()
    owner.cards = [seen(2)]
    let review = ReviewViewModel(store: owner, deck: [card()])
    review.flip()
    review.grade(.good)
    #expect(!owner.reviewed.contains("lat"))
}

@MainActor
@Test func onlyARealReviewEarnsRetained() {
    let owner = store()
    owner.cards = [seen(8)]
    let review = ReviewViewModel(store: owner, deck: [card()])
    review.flip()
    review.grade(.good)

    #expect(review.finished)
    #expect(owner.reviewed.contains("lat"))
    // Being Mastered alone leaves Retido owed — a real review is what ticks the
    // last rung of the node's own plan.
    let plan = ladder
    #expect(phaseIndex(plan, planGates(plan), state: .mastered) == plan.count - 1)
    #expect(phaseIndex(plan, planGates(plan), state: .mastered,
                       reviewed: owner.reviewed.contains("lat")) == plan.count)
    // The card leaves today's deck the moment it is graded; where it goes next
    // is the server's answer, not this client's.
    #expect(owner.deck.isEmpty)
}

@MainActor
@Test func readingsAverageAndSortWorstFirst() {
    let owner = store()
    owner.recordCalib("lat", felt: 90, real: 30)
    owner.recordCalib("lat", felt: 80, real: 40)
    #expect(owner.calib.count == 1)
    #expect(owner.calib[0].felt == 85)
    #expect(owner.calib[0].real == 35)

    owner.recordCalib("der", felt: 70, real: 68)
    owner.recordCalib("lim", felt: 30, real: 70)
    let items = calibItems(owner.calib, owner.graph)
    #expect(items.map(\.verdict) == [.over, .under, .ok])
    // A node that isn't on the map still reads as itself rather than vanishing.
    #expect(items[1].label == "lim")
}

@MainActor
@Test func theDraftCoversWhatItIsGivenAndSkipsWhatWasNeverTaught() {
    let owner = store()
    owner.graph = ConceptGraph(nodes:
        (0..<12).map { ConceptNode(id: "n\($0)", label: "Nó \($0)") }
        + [ConceptNode(id: "lacuna", label: "Lacuna", gap: true)])
    owner.states = Dictionary(uniqueKeysWithValues:
        owner.graph.nodes.map { ($0.id, NodeState.mastered) })

    // One draft's worth, and never a gap: a gap is a concept the learner has
    // not met, so a card asking them to recall it is a card about nothing.
    #expect(owner.uncovered.count == retainDraftNodes)
    #expect(!owner.uncovered.contains { $0.id == "lacuna" })
}

@MainActor
@Test func theReviewBudgetSitsInTheSameBandTheBrowserUses() {
    let owner = store()
    // `retainPlan` on the web: min(15, max(5, round(target / 2))).
    owner.dailyTarget = 60
    #expect(owner.reviewBudgetMin == 15)
    owner.dailyTarget = 4
    #expect(owner.reviewBudgetMin == 5)
    owner.dailyTarget = 20
    #expect(owner.reviewBudgetMin == 10)
}

@MainActor
@Test func anAnswerWrittenBeforeTheFlipBelongsToThatCardOnly() {
    // W4.3: the answer and the judge's read of it are the card's, and go with it.
    let owner = store()
    let review = ReviewViewModel(store: owner, deck: [card("c1"), card("c2")])
    review.said = "a guess"
    review.flip()
    #expect(review.stage == .reveal)
    review.grade(.good)
    #expect(review.index == 1)
    #expect(review.said.isEmpty)
    #expect(review.suggest == nil)
}
