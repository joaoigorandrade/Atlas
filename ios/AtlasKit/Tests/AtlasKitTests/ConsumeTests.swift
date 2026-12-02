import Foundation
import Testing
@testable import AtlasKit

/// The reading pass's own rules — the ones that gate the phase and the ones the
/// map reads afterwards. Everything else on screen 14 is layout; these are what
/// lie to the learner if they drift.

@MainActor private func store() -> AtlasStore {
    AtlasStore(
        api: AtlasAPI(baseURL: URL(string: "https://atlas.test")!),
        auth: AtlasAuth(),
        graph: ConceptGraph(
            nodes: [ConceptNode(id: "lat", label: "Limites laterais")],
            edges: []
        ),
        states: ["lat": .frontier],
        subject: "Cálculo I"
    )
}

/// A pass of `sections` sections, seeded straight into the warm cache the way a
/// stored reading arrives from the topic's content.
@MainActor private func reading(_ store: AtlasStore, _ raw: [JSONValue]) {
    store.seedWarm([
        RunStore.ContentItem(nodeId: "lat", kind: "consume", variant: "", payload: .array(raw))
    ])
}

/// One section, with whatever check is handed in.
private func section(_ id: String, check: JSONValue? = nil) -> JSONValue {
    var fields: [String: JSONValue] = [
        "id": .string(id),
        "kicker": .string("1 · O que é"),
        "body": .array([.string("Uma explicação.")]),
        "takeaway": .string("O ponto."),
    ]
    if let check { fields["check"] = check }
    return .object(fields)
}

private func check(correct: [Bool]) -> JSONValue {
    .object([
        "q": .string("Qual delas?"),
        "opts": .array(correct.map { .object(["label": .string("uma"), "correct": .bool($0)]) }),
        "right": .string("Isso."),
        "wrong": .string("Quase."),
    ])
}

@MainActor private func consume(_ store: AtlasStore) -> ConsumeViewModel {
    ConsumeViewModel(session: SessionViewModel(node: store.graph.nodes[0], store: store), api: store.api)
}

@MainActor
@Test func aCheckWithNoRightAnswerLeavesTheSectionUngatedRatherThanStuck() {
    let store = store()
    // `consume` is generated on the device, where no `validatePrediction` runs.
    // A check nobody can pass would be a gate that never opens on a screen
    // whose only exit is the back arrow.
    reading(store, [section("c1", check: check(correct: [false, false, false]))])
    let model = consume(store)
    #expect(model.chunk?.check == nil)
    #expect(model.checkDone)

    // Two right answers is the same kind of unanswerable, and so is one option.
    reading(store, [])
    store.warm.clear()
    reading(store, [section("c1", check: check(correct: [true, true, false]))])
    #expect(consume(store).chunk?.check == nil)
}

@MainActor
@Test func aCheckIsAnsweredOnceAndAMissLetsTheReadingGoOn() {
    let store = store()
    reading(store, [
        section("c1", check: check(correct: [false, true, false])),
        section("c2", check: check(correct: [true, false, false])),
    ])
    let model = consume(store)
    model.sawWriting("c1") // past the pretest, onto the end-of-section check

    #expect(model.checkDone == false)
    model.pick(0)
    // A miss shows the right answer and the reading goes on; a second pick
    // would be elimination, not comprehension.
    #expect(model.answer == CheckAnswer(oi: 0, correct: false))
    #expect(model.grade == false)
    #expect(model.checkDone)
    model.pick(1)
    #expect(model.answer?.correct == false)
    // Kept in the browser's shape, so the recap there names it too.
    #expect(store.consumeProgress["lat"]?.fields?["checks"]?.fields?["c1"]?.fields?["correct"] == .bool(false))

    model.advance()
    #expect(model.index == 1)
    #expect(model.grade == nil)
    #expect(model.checkDone == false)
}

@MainActor
@Test func theReadingResumesWhereItWasLeftRatherThanAtSectionOne() {
    let store = store()
    reading(store, [
        section("c1", check: check(correct: [true, false, false])),
        section("c2", check: check(correct: [true, false, false])),
        section("c3"),
    ])

    let first = consume(store)
    first.sawWriting("c1")
    first.pick(0)
    first.advance()
    #expect(first.index == 1)

    // A phone call, a pop back to the map, a re-entry: the pass is the longest
    // surface in Atlas, and starting it over is re-reading ten minutes of prose.
    let second = consume(store)
    #expect(second.index == 1)
    // And the section already answered stays answered.
    #expect(store.reading("lat")?.checks.contains("c1") == true)

    second.sawWriting("c2")
    second.pick(0)
    second.advance()
    let third = consume(store)
    #expect(third.index == 2)
    #expect(third.rail.count == 3)
}

@MainActor
@Test func theRailNeverShrinksUnderTheLearner() {
    let store = store()
    reading(store, [section("c1"), section("c2"), section("c3")])
    let model = consume(store)
    model.advance()
    #expect(model.rail.count == 3)

    // The pass is regenerated and only one section has landed so far. The rail
    // holds its high-water mark rather than collapsing to a single segment.
    store.warm.clear()
    reading(store, [section("c1")])
    #expect(consume(store).rail.count == 3)
}

@MainActor
@Test func aDayOnTheStreakIsWorkAndNotAMountedScreen() {
    let held = (Defaults.streak, Defaults.lastActiveDay)
    defer { (Defaults.streak, Defaults.lastActiveDay) = held }
    Defaults.streak = 0
    Defaults.lastActiveDay = ""

    let store = store()
    // Opening a node, seeing the wrong phase and backing out is not a day: a
    // streak is adherence, and mounting a screen is not adherence.
    let pass = SessionViewModel(node: store.graph.nodes[0], store: store)
    #expect(store.streak == 0)
    // Getting somewhere is.
    pass.advance()
    #expect(store.streak == 1)
}

@MainActor
@Test func aRedoCanNeverLandOnAPhaseTheNodeDoesNotRun() {
    let store = store()
    let node = store.graph.nodes[0]
    // Retido belongs to the Review tab. This shell hides the tab bar, the nav
    // bar and the back button, so a route that asked for it here would push a
    // screen with no way out.
    #expect(SessionViewModel(node: node, store: store, phase: .retain).phase == .consume)
    // A rung of the ladder is a real redo.
    #expect(SessionViewModel(node: node, store: store, phase: .perform).phase == .perform)
}

@MainActor
@Test func theLensCarriesTheSectionOnScreenAndStopsTheReadAloud() {
    let store = store()
    reading(store, [section("c1"), section("c2")])
    let model = consume(store)
    model.open(.analogy)

    let request = try! #require(model.lens)
    #expect(request.chunk.id == "c1")
    #expect(request.context["lens"] == .string("analogy"))
    #expect(request.context["takeaway"] == .string("O ponto."))
    // The chip is tapped by someone who did not follow the section; a voice
    // still reading it underneath does not help.
    #expect(model.speaker.speaking == false)

    // The lens reached for twice is the one marked on every later section.
    #expect(store.preferredLens == nil)
    model.open(.analogy)
    #expect(store.preferredLens == .analogy)
}

@Test func readAloudIsPackedIntoRequestsUnderTheRoutesCap() {
    // `/api/speech` refuses anything over 4 000 characters, and a
    // five-paragraph section is over it — which used to fail in silence.
    let long = String(repeating: "Uma frase inteira. ", count: 400)
    let clips = Speaker.batched([long], limit: 3_500)
    #expect(clips.count > 1)
    #expect(clips.allSatisfy { $0.count <= 3_500 })
    // Nothing is dropped on the way through.
    #expect(clips.joined(separator: " ").count >= long.trimmed.count - clips.count)

    // Short paragraphs travel together rather than as one request each.
    #expect(Speaker.batched(["Um.", "Dois.", "Três."]).count == 1)
    #expect(Speaker.batched(["", "   "]).isEmpty)
}

/// The model writes markdown emphasis into its prose. `Text(verbatim:)` printed
/// the markers; the voice read them out. Both go through `Markdown` now, so
/// this is the one check that keeps the two halves the same string.
@Suite("Markdown na leitura")
struct MarkdownTests {
    @Test("os marcadores de ênfase somem do que se lê e do que se fala")
    func stripsEmphasis() {
        let written = "vetores que *geram* o espaço e são **independentes**"
        #expect(Markdown.plain(written) == "vetores que geram o espaço e são independentes")
        // What the screen draws is the same characters, styled — never the
        // markers, and never the fallback of showing the raw string.
        #expect(String(Markdown.rich(written).characters) == Markdown.plain(written))
    }

    @Test("prosa sem marcação atravessa intacta, espaços inclusive")
    func leavesPlainProseAlone() {
        let plain = "Se v = (1, 2) e w = (-2, -4), então w = -2·v."
        #expect(Markdown.plain(plain) == plain)
    }
}

@MainActor
@Test func aSectionAlreadyReadStaysOnThePageAndStaysAnswered() {
    let store = store()
    reading(store, [
        section("c1", check: check(correct: [true, false, false])),
        section("c2", check: check(correct: [true, false, false])),
    ])
    let model = consume(store)
    model.sawWriting("c1")
    model.sawWriting("c2")
    model.pick(0)
    model.advance()
    #expect(model.index == 1)
    #expect(model.grade == nil)
    // One scroll: the section read is still on the page, still answered.
    #expect(model.visible.map(\.id) == ["c1", "c2"])
    #expect(model.answers["c1"]?.correct == true)
    model.pick(1)
    #expect(model.answer?.correct == false)
    #expect(store.reading("lat")?.idx == 1)
}

@MainActor
@Test func theSectionBeingWrittenIsReadableButGatesNothing() {
    let store = store()
    // What a redraw of the slot being written looks like on the wire
    // (`draftConsumeSection`): the kicker and the paragraphs so far, and none of
    // the material the model has not reached yet.
    let draft = JSONValue.object([
        "id": .string("c2"),
        "kicker": .string("2 · Onde quebra"),
        "body": .array([.string("A primeira metade de um parágraf")]),
    ])
    reading(store, [section("c1", check: check(correct: [true, false, false])), draft])
    let model = consume(store)

    // It decodes and it is on screen — that is the whole point of streaming it.
    #expect(model.chunks.count == 2)
    #expect(model.chunks[1].settled == false)
    #expect(model.chunks[1].body.count == 1)

    // But it is not a section the reading has: the rail would grow a slot that
    // can still fail, and the recap would total a section nobody wrote.
    #expect(model.landed == 1)
    #expect(model.rail.count == 1)

    // And it cannot be left. Its check has not been written, and "no check"
    // means "ungated" everywhere else on this screen.
    model.sawWriting("c1")
    model.pick(0)
    model.advance()
    #expect(model.index == 1)
    #expect(model.chunk?.settled == false)
    #expect(model.checkDone == false)
    // Nor read aloud: half a section stops mid-sentence and cannot resume.
    #expect(model.spoken(model.chunks[1]).isEmpty)
}

// W3.3 — the section's check, asked once before the section is read.

@MainActor
@Test func aRightGuessBeforeReadingPassesTheSectionAndFoldsIt() {
    let store = store()
    reading(store, [section("c1", check: check(correct: [false, true, false])), section("c2")])
    let model = consume(store)
    #expect(model.pretesting)

    model.guess(1)
    // Held for its confidence tap: nothing counts until it is placed.
    #expect(model.held?.oi == 1)
    #expect(model.checkDone == false)
    model.bet(2)
    #expect(model.held == nil)
    #expect(model.checkDone)
    #expect(model.folded(model.chunks[0]))
    #expect(model.pretesting == false)
    #expect(store.reading("lat")?.pretest["c1"] == true)
    #expect(store.reading("lat")?.stakes["c1"] == 2)
    #expect(store.reading("lat")?.checks.contains("c1") == true)
    #expect(consume(store).pretesting == false)
    let again = consume(store)
    #expect(again.folded(again.chunks[0]))
}

@MainActor
@Test func aRightGuessBetNotSureIsReadAndCheckedAnyway() {
    let store = store()
    reading(store, [section("c1", check: check(correct: [false, true, false]))])
    let model = consume(store)
    model.guess(1)
    model.bet(0)
    #expect(model.checkDone == false)
    #expect(model.folded(model.chunks[0]) == false)
    #expect(model.pretestNote(model.chunks[0]) != nil)
    model.pick(1)
    #expect(model.checkDone)
}

@MainActor
@Test func aMissedGuessRevealsNothingAndTheCheckWaitsAtTheEnd() {
    let store = store()
    reading(store, [section("c1", check: check(correct: [false, true, false]))])
    let model = consume(store)

    model.guess(0)
    model.bet(1)
    #expect(model.checkDone == false)
    #expect(model.grade == nil)
    #expect(model.pretesting == false)
    #expect(model.guessMissed("c1"))
    #expect(store.reading("lat")?.pretest["c1"] == false)
    model.guess(1)
    #expect(model.checkDone == false)

    model.pick(1)
    #expect(model.checkDone)
    #expect(model.guessMissed("c1") == false)
}

@MainActor
@Test func proseReadWhileItWasBeingWrittenIsNeverPretested() {
    let store = store()
    reading(store, [section("c1", check: check(correct: [true, false, false]))])
    let model = consume(store)
    model.sawWriting("c1")
    #expect(model.pretesting == false)
}

@MainActor
@Test func aCheckPassedInTheBrowserReadsAsPassedHere() {
    let store = store()
    // The browser writes `{ oi, correct }`; a bare `true` is what this client
    // used to write. Both are a pass; a recorded miss is not.
    store.consumeProgress["lat"] = .object([
        "checks": .object([
            "c1": .object(["oi": .number(1), "correct": .bool(true)]),
            "c2": .bool(true),
            "c3": .object(["oi": .number(0), "correct": .bool(false)]),
        ]),
        "pretest": .object(["c1": .bool(true), "c3": .bool(false)]),
    ])
    let progress = store.reading("lat")
    #expect(progress?.checks == ["c1", "c2"])
    #expect(progress?.pretest == ["c1": true, "c3": false])
}

// W3.4 — a reading known end to end leads with proving it.

@Test func aCleanPretestNeedsEverySectionGuessedRight() {
    let clean = ReadingProgress(total: 3, pretest: ["a": true, "b": true, "c": true], finished: true, handedOff: false)
    #expect(pretestClean(clean))
    #expect(pretestClean(clean, sections: 4) == false)
    var missed = clean
    missed.pretest["b"] = false
    #expect(pretestClean(missed) == false)
    var unfinished = clean
    unfinished.finished = false
    #expect(pretestClean(unfinished) == false)
    let one = ReadingProgress(total: 1, pretest: ["a": true], finished: true, handedOff: false)
    #expect(pretestClean(one) == false)

    #expect(provesOnSight(ladder, [.consume], state: .learning, reading: clean, shaky: nil))
    #expect(provesOnSight(ladder, [.consume, .perform], state: .learning, reading: clean, shaky: nil) == false)
    #expect(provesOnSight(ladder, [.consume], state: .learning, reading: clean, shaky: .reviewMiss) == false)
}

@MainActor
@Test func provingFromTheReadingClosesItAndOpensTheProofGateUnderAChallenge() async {
    let store = store()
    reading(store, [
        section("c1", check: check(correct: [true, false, false])),
        section("c2", check: check(correct: [true, false, false])),
    ])
    let session = SessionViewModel(node: store.graph.nodes[0], store: store)
    let model = ConsumeViewModel(session: session, api: store.api)
    await model.load()
    model.guess(0)
    model.bet(1)
    model.advance()
    model.guess(0)
    model.bet(1)
    model.finish()
    #expect(model.knewAll)

    model.knowIt()
    #expect(store.phasesDone["lat"]?.contains(.consume) == true)
    #expect(session.phase == proofGate(store.graph.nodes[0].plan))
    #expect(store.challenge == "lat")
}
