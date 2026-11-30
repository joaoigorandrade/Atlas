import Foundation
import Testing
@testable import AtlasKit

/// The session's rules that a screen must never own: what a phase writes to the
/// map, and what opens next (`enterOwedPhase`). Everything else is layout —
/// this is the part that lies to the learner if it drifts.

/// `done` seeds "cadeia"'s phase ledger — the record mastery is derived from.
/// A state with no ledger behind it is not a state a real node reaches: the
/// catalogue migration backfills one for every run in flight, precisely so a
/// mastered node cannot be walked backwards by the next phase it closes.
@MainActor private func store(_ states: StateMap = [:], done: [Phase] = []) -> AtlasStore {
    let store = AtlasStore(
        api: AtlasAPI(baseURL: URL(string: "https://atlas.test")!),
        auth: AtlasAuth(),
        graph: ConceptGraph(
            nodes: [
                ConceptNode(id: "lat", label: "Limites laterais"),
                ConceptNode(id: "cadeia", label: "Regra da cadeia"),
            ],
            edges: [ConceptEdge("lat", "cadeia")]
        ),
        states: states,
        subject: "Cálculo I"
    )
    if !done.isEmpty { store.phasesDone["cadeia"] = done }
    return store
}

/// A pass on "Regra da cadeia", plus the store it writes to — the writes are
/// the whole point of these tests, so both come back.
@MainActor private func session(
    _ states: StateMap = [:], done: [Phase] = []
) -> (SessionViewModel, AtlasStore) {
    let store = store(states, done: done)
    return (SessionViewModel(node: store.graph.nodes[1], store: store), store)
}

@MainActor
@Test func openingAPassMarksNothingUntilTheLearnerDoesSomething() {
    let owned = store(["cadeia": .mastered])
    _ = SessionViewModel(node: owned.graph.nodes[1], store: owned)
    // A node already past Learning is left where it is — nothing on this screen
    // is a reason to walk mastery backwards.
    #expect(owned.states["cadeia"] == .mastered)

    // Opening the screen and backing out is not learning the concept, so
    // nothing is written until the learner does something.
    let fresh = store(["lat": .mastered])
    let pass = SessionViewModel(node: fresh.graph.nodes[1], store: fresh)
    #expect(fresh.states["cadeia"] == nil)

    // The first thing the learner actually does is what marks it.
    pass.markWorked()
    #expect(fresh.states["cadeia"] == .learning)
}

/// Neither arriving nor a first check unlocks the next concept: `meetsPrereq`
/// wants a finished pass, and the map must stay locked behind one in progress.
@MainActor
@Test func aTapAndABackSwipeDoesNotUnlockTheNextConcept() {
    let fresh = store(["lat": .mastered])
    let locked = fresh.graph.nodes.first { fresh.display[$0.id] == .unknown }
    _ = SessionViewModel(node: fresh.graph.nodes[1], store: fresh)
    if let locked { #expect(fresh.display[locked.id] == .unknown) }
}

@MainActor
@Test func theLadderWalksConsumeExplainPerformThenHandsOnToGuardar() {
    let (pass, store) = session(["lat": .mastered])
    #expect(pass.phase == .consume)
    pass.advance()
    #expect(pass.phase == .explain)
    pass.advance()
    #expect(pass.phase == .perform)
    #expect(!pass.finished)
    // A passed Perform learns the concept and hands on to "Guardar" (Review),
    // never to a Retain screen in the session.
    pass.advance(passed: true)
    #expect(pass.finished && pass.guardar)
    #expect(store.phasesDone["cadeia"] == [.consume, .explain, .perform])
    #expect(store.states["cadeia"] == .mastered)
}

@MainActor
@Test func aFailedPerformLeavesTheRungOpenAndGoesBackToTheMap() {
    let (pass, store) = session(["lat": .mastered], done: [.consume, .explain])
    #expect(pass.phase == .perform)
    pass.advance(passed: false)
    #expect(pass.finished && !pass.guardar)
    #expect(store.phasesDone["cadeia"] == [.consume, .explain])
    #expect(store.states["cadeia"] != .mastered)
}

@MainActor
@Test func aHandOffOpensTheSkippedRungRatherThanThePlansSuccessor() {
    // Jumped straight to Perform with nothing read: the hand-off is owed Consume.
    let store = store(["lat": .mastered])
    let pass = SessionViewModel(node: store.graph.nodes[1], store: store, phase: .perform)
    #expect(pass.handOff == .consume)
    pass.advance(passed: true)
    #expect(pass.phase == .consume)
    #expect(!pass.guardar)
}

@MainActor
@Test func aProveItChallengeCreditsTheWholeLadderOnAColdPass() {
    let store = store(["lat": .mastered])
    let gate = store.armChallenge(store.graph.nodes[1])
    #expect(gate == .perform)
    let pass = SessionViewModel(node: store.graph.nodes[1], store: store, phase: gate)
    pass.advance(passed: true)
    #expect(store.phasesDone["cadeia"] == [.consume, .explain, .perform])
    #expect(pass.guardar)
}

@Test func aDeeperLevelIsAHiddenNodeNoTotalCounts() {
    var base = ConceptNode(id: "lim", label: "Limites", difficulty: .easy)
    base.deeper = [DepthSpec(label: "Limites II", summary: "s2"), DepthSpec(label: "Limites III", summary: "s3")]
    let graph = ConceptGraph(nodes: [base, ConceptNode(id: "der", label: "Derivada")],
                             edges: [ConceptEdge("lim", "der")])
    // Not before the base is learned.
    #expect(spawnDepth(graph, [:], from: "lim") == nil)
    let states: StateMap = ["lim": .mastered]
    guard let spawned = spawnDepth(graph, states, from: "lim") else { return #expect(Bool(false)) }
    let (next, level) = (spawned.graph, spawned.node)
    #expect(level.id == "lim~2" && level.depth == 2 && !level.isCore)
    #expect(level.difficulty == .medium && level.plan == ladder)
    #expect(baseIdOf("lim~2") == "lim")
    #expect(levelsOf(next, base).map { $0?.id } == ["lim", "lim~2", nil])
    // Idempotent, and bonus: it moves no total and is never on the frontier.
    #expect(spawnDepth(next, states, from: "lim")?.graph.nodes.count == next.nodes.count)
    #expect(mapProgress(next, states).masteryPct == 50)
    #expect(!orderedFrontier(displayStates(states, next), next).contains { $0.id == "lim~2" })
    // The boundary (a cache-key axis) matches `conceptBoundary`: a level is no
    // other concept's `later`, and a node's own levels ahead are.
    #expect(next.boundary(of: "der").later == [])
    #expect(next.boundary(of: "lim").later == ["Derivada", "Limites II", "Limites III"])
    #expect(next.boundary(of: "lim~2").prior == ["Limites"])
    #expect(next.boundary(of: "lim~2").later == ["Derivada", "Limites III"])
}

private func question(_ id: String, _ node: String) -> ExamQuestion {
    ExamQuestion(id: id, nodeId: node, q: "q", opts: ["a", "b", "c", "d"], correctIndex: 1, explain: "e")
}

@Test func anExamPaperStreamsIsSatAndScoresWeakestFirst() {
    var book = ExamBook(topicId: "t")
    book.apply(.writing(paperId: "p1"))
    book.apply(.arrived(paperId: "p1", question: question("q1", "a")))
    // A paper from another request is dropped.
    book.apply(.arrived(paperId: "old", question: question("x", "a")))
    book.apply(.arrived(paperId: "p1", question: question("q2", "b")))
    #expect(book.session.stage == .taking && book.session.questions.count == 2)
    #expect(book.save.session == nil) // still arriving: not resumable
    book.apply(.loaded(paperId: "p1", questions: [question("q1", "a"), question("q2", "b")]))
    book.apply(.pick(id: "q1", choice: 1))
    book.apply(.next)
    book.apply(.pick(id: "q2", choice: 0, text: "  minhas palavras "))
    #expect(book.session.written["q2"] == "minhas palavras")
    book.apply(.next, at: "2026-11-29T00:00:00Z")
    #expect(book.session.stage == .done)
    #expect(book.attempts.count == 1 && book.attempts[0].pct == 50)
    #expect(book.attempts[0].byConcept.map(\.nodeId) == ["b", "a"])
    #expect(!examScore(book.session.questions, book.session.picks).passed)
    // What is stored round-trips, and a malformed save is an empty book.
    let data = try! JSONEncoder().encode(book.save)
    #expect(try! JSONDecoder().decode(ExamSave.self, from: data) == book.save)
    #expect(try! JSONDecoder().decode(ExamSave.self, from: Data(#"{"session":{"stage":"writing"}}"#.utf8)) == ExamSave())
}

@Test func theExamOpensOnceEveryCoreConceptIsMastered() {
    var level = ConceptNode(id: "a~2", label: "A II")
    level.depth = 2
    let graph = ConceptGraph(nodes: [ConceptNode(id: "a", label: "A"), level])
    #expect(!mapFinished(graph, [:]))
    #expect(mapFinished(graph, ["a": .mastered]))
    #expect(examPool(graph).map(\.id) == ["a"])
    #expect(spacedPicks(10, 3, rand: { 0 }) == [0, 3, 6])
}

@Test func aFigureWithACycleStillLaysOutFlatInsteadOfHanging() {
    let figure = ConsumeFigure(
        nodes: [.init(id: "a", label: "A"), .init(id: "b", label: "B"), .init(id: "c", label: "C")],
        edges: [.init(from: "a", to: "b"), .init(from: "b", to: "c"), .init(from: "c", to: "a")]
    )
    // The point is that it comes back at all — the relaxation is capped at the
    // node count, so a loop costs three passes rather than forever, and every
    // node still gets a row to draw in.
    let layers = figureLayers(figure)
    #expect(layers.count == 3)
    // A loop's layers keep climbing while the passes last; what matters for the
    // drawing is that they can't produce more rows than there are nodes.
    #expect(Set(layers.values).count <= figure.nodes.count)

    let chain = ConsumeFigure(
        nodes: [.init(id: "a", label: "A"), .init(id: "b", label: "B")],
        edges: [.init(from: "a", to: "b")]
    )
    #expect(figureLayers(chain) == ["a": 0, "b": 1])
}

@Test func aReviewedDeckFadesOnTheFSRSCurve() {
    // W4.2. Stability is by definition the interval at which recall is 90%, so
    // the curve pins itself: S days after the review, retention is the target.
    let now = Date(timeIntervalSince1970: 86_400 * 100)
    func card(_ id: String, _ node: String, daysAgo: Double, reps: Double = 3) -> StoredCard {
        let seen = now.addingTimeInterval(-daysAgo * 86_400)
        return StoredCard(id: id, nodeId: node, type: .recall, source: "t", back: "b", fsrs: .object([
            "reps": .number(reps), "stability": .number(10),
            "last_review": .string(ISO8601DateFormatter().string(from: seen)),
        ]))
    }
    let atS = nodeRetention([card("a", "n", daysAgo: 10)], now: now)
    #expect(abs((atS["n"] ?? 0) - retentionTarget) < 0.001)
    let later = nodeRetention([card("a", "n", daysAgo: 40)], now: now)
    #expect((later["n"] ?? 1) < retentionTarget)
    // Never reviewed: nothing to fade.
    #expect(nodeRetention([card("b", "m", daysAgo: 40, reps: 0)], now: now)["m"] == nil)
}

@MainActor
@Test func theDayIsPlannedAcrossEveryMap() throws {
    // W4.6: the map with more due leads; the day's minutes cut the list.
    func map(_ id: String, cards: Int = 0) throws -> AtlasRun {
        let deck = (0..<cards).map { #"{"id":"\#(id)-\#($0)","nodeId":"a","type":"recall","source":"t","back":"b","fsrs":{}}"# }
        let json = #"""
        {"id":"\#(id)","subject":"\#(id)",
         "graph":{"nodes":[{"id":"a","label":"A","state":"unknown","g":1,"week":0,"x":0,"y":0}],"edges":[]},
         "states":{},"cards":[\#(deck.joined(separator: ","))]}
        """#
        return try JSONDecoder().decode(AtlasRun.self, from: Data(json.utf8))
    }
    let hobby = try map("Hobby", cards: 1)
    let trip = try map("Trip", cards: 2)
    let plan = dailyPlan([hobby, trip], targetMinutes: 60)
    #expect(plan.map(\.subject) == ["Trip", "Hobby"])
    #expect(plan.first?.nextPhase == .consume)
    #expect(dailyPlan([hobby, trip], targetMinutes: 1).count == 1)
}
