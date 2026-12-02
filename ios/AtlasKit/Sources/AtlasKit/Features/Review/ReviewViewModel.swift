import Observation
import SwiftUI

/// Screen 19 — one pass over the deck ("Guardar" right after a Perform, the
/// daily "Revisão" after that), plus how that deck came to exist.
///
/// It owns which card is on screen, what a grade writes back (the scheduler,
/// the confidence reading, the review history that earns Retained) and the
/// card draft for concepts learned since they were last carded. Mirrors
/// `retainReducer` plus the write-backs `useRetain` keeps beside it. A miss
/// never touches the map (PLAN-FLOW §5): it re-explains, links back to the
/// reading, and the scheduler deals it again.
@Observable
@MainActor
public final class ReviewViewModel {
    public enum Stage { case question, reveal, failed }

    public private(set) var deck: [ReviewCard]
    public private(set) var index = 0
    public private(set) var stage: Stage = .question
    /// The grade each card got, keyed by its **position** in the deck — a
    /// missed card comes back with the same id, and keying by id lit its
    /// second slot on the rail before the learner had answered it.
    public private(set) var results: [Int: ReviewGrade] = [:]
    public private(set) var finished = false
    /// Why there is nothing on screen — a clear queue, or an honest failure.
    public private(set) var message = ""
    public private(set) var drafting = false
    /// The 30-second aside on a turned card ("Explicar · aparte rápido").
    public private(set) var aside = false
    /// The aside's body for the card on screen — nil while it is written.
    public private(set) var explanation: CardExplanation?
    /// The aside could not be written; the card's own re-explanation stands in.
    public private(set) var explainFailed = false
    /// What the latest grade or suspension changed, so it can be taken back.
    private var undo: Undo?
    public var canUndo: Bool { undo != nil }

    private let store: AtlasStore
    /// The map this deck was dealt from. The tab outlives a switch in "Seus
    /// mapas", and a pass left half-done on the last map must not be graded
    /// into this one.
    let topicId: String?
    /// Deck positions dealt again inside this pass (a miss's learning step).
    /// Their interval labels were the first trip's, so they show none.
    private var relearn: Set<Int> = []
    /// How sure the learner said they were as they turned the card — an index
    /// into `felt`. Cleared with the card.
    private var sure: Int?
    /// What the learner answered before turning the card (W4.3). Bound by the
    /// screen; cleared with the card.
    public var said = ""
    /// The judge's read of `said`: did it come back? A suggestion ringed on the
    /// grade buttons — the grade stays the learner's.
    public private(set) var suggest: (grade: ReviewGrade, read: String)?
    private var judge: Task<Void, Never>?
    let dictation = Dictation()

    /// One grade or suspension, as `useRetainUndo`'s `UndoEntry`.
    private struct Undo {
        let card: ReviewCard
        let index: Int
        /// The stage it was taken from — a suspension from the fail stage goes
        /// back to the fail stage, since its grade stands.
        let stage: Stage
        /// The grade's ticket; nil for a suspension.
        let ticket: Int?
        /// The node this grade earned Retido.
        let retained: String?
        /// A suspension's deck before it, and how long the deck was after it.
        let deck: [ReviewCard], relearn: Set<Int>, kept: Int
    }
    /// Grades numbered as they are sent, so a scheduler answer for one that was
    /// taken back cannot requeue it.
    private var tickets = 0
    private var voided: Set<Int> = []
    /// Where a grade's requeued copy landed in the deck, by ticket.
    private var requeuedAt: [Int: Int] = [:]

    /// `CONFIDENCE_FELT` — the three ways to turn a card, as a percentage.
    static let felt = [35, 65, 90]
    /// `MAX_TRIPS`: the most times one card is dealt in a pass.
    static let maxTrips = 4
    /// `LEARN_AHEAD_MS`: a step due this soon still comes back in this pass.
    static let learnAhead: TimeInterval = 120

    public init(store: AtlasStore, deck: [ReviewCard] = []) {
        self.store = store
        self.deck = deck
        topicId = store.topicId
    }

    public var card: ReviewCard? { deck[safe: index] }

    /// The interval a grade would schedule for the card on screen.
    public func interval(for grade: ReviewGrade) -> String? {
        guard let card, !relearn.contains(index) else { return nil }
        return card.label(for: grade)
    }
    public var hasCard: Bool { card != nil && !finished }
    /// Cards still to answer, this one included.
    public var remaining: Int { finished ? 0 : max(0, deck.count - index) }
    /// Minutes left — the queue is framed in minutes, never a wall of cards.
    public var minutesLeft: Int { Int((Double(remaining) * cardMinutes).rounded()) }
    /// One colour per card, prepared outside the layout pass.
    public var rail: [Color?] { deck.indices.map { results[$0]?.tint } }
    /// How far through the deck the pass is — the budget bar.
    public var progress: Double { deck.isEmpty ? 0 : Double(deck.count - remaining) / Double(deck.count) }

    /// Anki's counts: what's left of each queue, the card on screen included —
    /// `new · learning · review`.
    public var counts: [Int] {
        var out = [0, 0, 0]
        for i in deck.indices where i >= index && !finished {
            switch relearn.contains(i) ? "learning" : deck[i].queue ?? "review" {
            case "new": out[0] += 1
            case "learning": out[1] += 1
            default: out[2] += 1
            }
        }
        return out
    }

    /// The queue chip — cards left, or "Fila limpa". A phone has no room for
    /// the minutes (`retainQueueLabel(…, withTime: false)`).
    public var queueLabel: String {
        if !hasCard { return String(localized: "Fila limpa") }
        return remaining == 1 ? String(localized: "1 cartão") : String(localized: "\(remaining) cartões")
    }

    public var waitingCopy: String {
        if drafting { return String(localized: "Escrevendo os cartões de hoje…") }
        if !message.isEmpty { return message }
        // A learner with forty cards, none of them due, is not a learner with
        // nothing learned.
        return store.cards.isEmpty
            ? String(localized: "Nada para revisar ainda. Aprenda um conceito e ele volta aqui.")
            : String(localized: "Nada vencendo agora. Suas memórias ainda estão firmes.")
    }

    /// When the next card comes back, worded.
    public var nextDueCopy: String? {
        guard let next = store.nextDue else { return nil }
        let when = next.formatted(.relative(presentation: .named))
        return String(localized: "Próximo cartão \(when).")
    }

    /// The retention forecast the deck endpoint answers with.
    public var forecast: [RetainContent.ForecastRow] { store.forecast }

    /// Only a failure offers a retry — a clear queue is not something to retry.
    public var canRetry: Bool { !message.isEmpty && !drafting }

    /// Cards graded in this pass — a pass that graded nothing has no
    /// done-for-today surface to show.
    public var gradedCount: Int { results.count }

    /// "Reensinar agora": move past the card and hand back the concept, whose
    /// reading is where a missed card goes back into the loop (`retainReteach`).
    func reteach() -> ConceptNode? {
        let node = failedNode
        if let node { store.warmUp(.consume, for: node) }
        advance()
        return node
    }

    /// The concept a missed card belongs to.
    public var failedNode: ConceptNode? {
        guard let card else { return nil }
        return store.graph.nodes.first { $0.id == card.node }
    }

    // MARK: - Filling the deck

    /// Deal what is due, then draft cards for concepts learned since they were
    /// last carded: behind an open pass they are dealt at its end
    /// (`draftInBackground`); with nothing due, the draft is the pass.
    public func open() async {
        if !hasCard {
            guard await deal() else { return }
            if !store.deck.isEmpty { reset(to: store.deck) }
        }
        let uncovered = store.uncovered
        guard !uncovered.isEmpty, !drafting else { return }
        drafting = true
        defer { drafting = false }
        if let error = await store.draftCards(for: uncovered) {
            if !hasCard {
                message = ErrorCopy.sentence(for: error, doing: String(localized: "montar sua revisão"))
            }
            return
        }
        guard topicId == store.topicId else { return }
        if !hasCard {
            if await deal() { reset(to: store.deck) }
            return
        }
        guard (try? await store.loadDeck()) != nil, hasCard else { return }
        let seen = Set(deck.map(\.id))
        let fresh = store.deck.filter { !seen.contains($0.id) }
        guard !fresh.isEmpty else { return }
        deck += fresh
        store.say(fresh.count == 1
            ? String(localized: "1 cartão novo dos conceitos mais recentes — no fim desta rodada")
            : String(localized: "\(fresh.count) cartões novos dos conceitos mais recentes — no fim desta rodada"))
    }

    /// Ask for the deck; false, with the reason on screen, when that failed.
    private func deal() async -> Bool {
        do {
            try await store.loadDeck()
            return true
        } catch {
            message = ErrorCopy.sentence(for: error, doing: String(localized: "carregar sua revisão"))
            return false
        }
    }

    private func reset(to deck: [ReviewCard]) {
        self.deck = deck
        index = 0
        stage = .question
        results = [:]
        relearn = []
        finished = deck.isEmpty
        message = ""
        (undo, requeuedAt) = (nil, [:])
    }

    /// Try again after a failure.
    public func retry() async {
        message = ""
        await open()
    }

    // MARK: - The pass

    /// Turn the card over — `sure` is the confidence tap that turned it.
    public func flip(sure: Int? = nil) {
        guard stage == .question, let card else { return }
        self.sure = sure
        stage = .reveal
        // An answer written or spoken first is checked as a one-row retrieval
        // against the back (the Recall judge) — "why" cards keep the plain flip.
        let answer = said.trimmed
        guard !answer.isEmpty, card.type != .why, let node = store.graph.byId[card.node] else { return }
        var context = store.context(for: node)
        context["mode"] = .string("recall")
        context["brief"] = .string(card.cloze.map { $0.joined(separator: " ___ ") } ?? card.front ?? "")
        context["cued"] = .bool(false)
        context["rubric"] = .array([.object([
            "subPoint": .string("the answer"),
            "mustConvey": .array([.string(card.answer ?? card.back)]),
        ])])
        context["answer"] = .string(answer)
        let sent = context, at = index
        judge?.cancel()
        judge = Task {
            guard let verdict: RubricJudgement = try? await store.api.judge("recall", sent),
                  !Task.isCancelled, at == index else { return }
            let came = verdict.verdicts.first { $0.i == 0 }?.verdict == "good"
            suggest = (came ? .good : .again, verdict.response)
        }
    }

    /// Grade the card on screen. Every trip is a real review, as in Anki: the
    /// scheduler moves it, and a card it brings back inside the learn-ahead
    /// window (a miss's 1-minute step) is dealt again before the pass ends.
    public func grade(_ grade: ReviewGrade) {
        guard stage == .reveal, let card else { return }
        let at = index
        let trips = deck.count { $0.id == card.id }
        tickets += 1
        let ticket = tickets
        // Read before the grade moves it: Retido is earned across a real gap.
        let lastSeen = store.cards.first { $0.id == card.id }?.lastSeen
        store.grade(card, grade) { [weak self] graded in
            guard let self, trips < Self.maxTrips, self.topicId == self.store.topicId,
                  !self.voided.contains(ticket),
                  case .string(let text)? = graded.fsrs.fields?["due"], let due = ISODate.parse(text),
                  due.timeIntervalSinceNow <= Self.learnAhead else { return }
            self.requeuedAt[ticket] = self.deck.count
            self.relearn.insert(self.deck.count)
            self.deck.append(card)
            // The pass ended before the scheduler answered: it isn't over yet.
            if self.finished { (self.finished, self.index, self.stage) = (false, self.deck.count - 1, .question) }
        }
        results[at] = grade
        store.markActiveToday()
        // The confidence tap against whether it came back at all — read off
        // the judged answer when there was one: a grade given after seeing the
        // back is the fluency this reading exists to catch.
        if !relearn.contains(at), let sure {
            let came = (suggest?.grade ?? grade) != .again
            store.recordCalib(card.node, felt: Self.felt[sure], real: came ? 100 : 0)
        }
        let retained = earnsRetained(grade, lastSeen: lastSeen) && store.reviewed.insert(card.node).inserted
        undo = Undo(card: card, index: at, stage: stage, ticket: ticket, retained: retained ? card.node : nil,
                    deck: [], relearn: [], kept: 0)
        if grade == .again { stage = .failed } else { advance() }
    }

    /// Take the card on screen out of rotation and move on without grading
    /// it; any later copy of it in this pass goes too.
    public func suspend() {
        guard let card, hasCard else { return }
        store.suspend(card)
        var kept: [ReviewCard] = [], again: Set<Int> = []
        for (i, c) in deck.enumerated() where i <= index || c.id != card.id {
            if relearn.contains(i) { again.insert(kept.count) }
            kept.append(c)
        }
        undo = Undo(card: card, index: index, stage: stage, ticket: nil, retained: nil,
                    deck: deck, relearn: relearn, kept: kept.count)
        (deck, relearn) = (kept, again)
        store.say(String(localized: "Cartão suspenso — ele não volta mais"))
        advance()
    }

    /// Take back the latest grade or suspension: the card, the pass, and the
    /// Retido it earned. The calibration reading stays — it recorded how sure
    /// the learner felt, which the undo doesn't change.
    public func takeBack() {
        guard let entry = undo else { return }
        undo = nil
        if let ticket = entry.ticket {
            voided.insert(ticket)
            if let at = requeuedAt.removeValue(forKey: ticket), at < deck.count {
                deck.remove(at: at)
                relearn = Set(relearn.compactMap { $0 == at ? nil : $0 > at ? $0 - 1 : $0 })
            }
            results[entry.index] = nil
            if let node = entry.retained { store.reviewed.remove(node) }
            store.undoGrade(entry.card)
        } else {
            // Whatever was dealt since the suspension stays, after the deck it took from.
            let shift = entry.deck.count - entry.kept
            let since = deck.dropFirst(entry.kept)
            relearn = entry.relearn.union(relearn.filter { $0 >= entry.kept }.map { $0 + shift })
            deck = entry.deck + since
            store.unsuspend(entry.card)
        }
        clearCard()
        (index, finished) = (entry.index, false)
        stage = entry.ticket == nil && entry.stage == .failed ? .failed : .question
        store.say(String(localized: "Desfeito — o cartão voltou ao que era"))
    }

    /// Open or close the quick aside. Its body is written the first time it
    /// opens on a card, then saved on the card so it is never written twice;
    /// should that fail, the card's own re-explanation stands in.
    public func toggleAside() {
        aside.toggle()
        guard aside, let card, explanation == nil else { return }
        if let saved = card.explain ?? store.cards.first(where: { $0.id == card.id })?.explain {
            return explanation = saved
        }
        explainFailed = false
        let at = index
        let label = store.graph.byId[card.node]?.label ?? String(localized: "Este nó")
        let body: [String: JSONValue] = [
            "topic": .string(store.subject), "nodeLabel": .string(label),
            "cardType": .string(card.type.rawValue),
            "brief": .string(card.cloze.map { $0.joined(separator: " ___ ") } ?? card.front ?? ""),
            "answer": .string(card.answer ?? card.back), "language": .string(AtlasAPI.language),
        ]
        Task {
            do {
                let written: CardExplanation = try await store.api.generate("cardExplain", body)
                if let i = store.cards.firstIndex(where: { $0.id == card.id }) { store.cards[i].explain = written }
                if at == index { explanation = written }
            } catch {
                if at == index { explainFailed = true }
            }
        }
    }

    /// What a card leaves behind when the next one is dealt: nothing.
    private func clearCard() {
        judge?.cancel()
        said = ""
        suggest = nil
        sure = nil
        aside = false
        explanation = nil
        explainFailed = false
    }

    /// Leave the fail stage, or the revealed card, for the next one.
    public func advance() {
        clearCard()
        guard index + 1 < deck.count else { return finished = true }
        index += 1
        stage = .question
    }

    /// A cloze card is its two halves around the blank; everything else asks
    /// its question outright.
    public func front(_ card: ReviewCard) -> String {
        guard let cloze = card.cloze, cloze.count == 2 else { return card.front ?? card.back }
        // The halves are written by a model and their edge whitespace is a
        // coin toss; here the string is the layout, so it owns the spaces.
        return cloze[0].trimmingCharacters(in: .whitespaces) + " ______ "
            + cloze[1].trimmingCharacters(in: .whitespaces)
    }

    /// A turned cloze card, its blank filled: the answer is set in its own
    /// question rather than printed a second time beneath it (`Question.tsx`).
    public func filled(_ card: ReviewCard) -> (before: String, answer: String, after: String)? {
        guard stage != .question, let cloze = card.cloze, cloze.count == 2,
              let answer = card.answer, !answer.isEmpty else { return nil }
        return (cloze[0].trimmingCharacters(in: .whitespaces) + " ", answer,
                " " + cloze[1].trimmingCharacters(in: .whitespaces))
    }

    /// The back, unless the filled blank already says all of it.
    public func back(_ card: ReviewCard) -> String? {
        guard filled(card) != nil,
              card.back.trimmingCharacters(in: .whitespacesAndNewlines)
                == card.answer?.trimmingCharacters(in: .whitespacesAndNewlines)
        else { return card.back }
        return nil
    }
}
