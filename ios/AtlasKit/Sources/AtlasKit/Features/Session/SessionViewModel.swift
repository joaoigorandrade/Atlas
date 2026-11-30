import Observation
import SwiftUI

/// One pass through the ladder on one node — Consume → Explain → Perform, and
/// the hand-off into "Guardar" (Review) once Perform passes.
///
/// It owns two things and nothing else: which phase is on screen, and the
/// mastery the phases write back. The content each phase renders belongs to
/// that phase's view; what a phase *means* for the map lives here, in one
/// place, mirroring `useSpiral.ts` and `enterOwedPhase`.
@Observable
@MainActor
public final class SessionViewModel: Identifiable {
    public let node: ConceptNode
    public private(set) var phase: Phase { didSet { warmNext(); noteReading(); mark() } }
    /// Set when the last phase hands back — the map takes the screen again.
    public private(set) var finished = false { didSet { if finished { Self.forget() } } }
    /// Set with `finished` when a passed Perform learned the concept: the
    /// shell opens "Guardar" — the Review pass over the concept's new cards —
    /// instead of the map (PLAN-FLOW §4, `onLearned` in `useSpiral.ts`).
    public private(set) var guardar = false

    /// The run itself: the phases read their content off it and write their
    /// mastery back through it.
    public let store: AtlasStore

    public nonisolated var id: String { node.id }

    /// Opens on the phase the node is actually owed. A locked node has no
    /// session at all, so the caller checks `phaseIndex` before making one.
    /// `phase` non-nil means the map asked for one particular phase again — a
    /// redo, not the next step of a pass — unless `resumed`, a cold launch
    /// reopening the pass it was killed in.
    public init(node: ConceptNode, store: AtlasStore, phase: Phase? = nil, resumed: Bool = false) {
        self.node = node
        self.store = store
        startState = store.display[node.id] ?? .unknown
        // Retido belongs to the Review tab — this shell has no screen for it
        // and no bar to leave one by — so a redo that asks for it opens on what
        // the node is actually owed.
        let gates = planGates(node.plan)
        let asked = phase ?? store.owedPhase(node)
        self.phase = gates.contains(asked) ? asked : (gates.first ?? .consume)
        warmNext()
        noteReading()
        mark()
    }

    /// Where the learner is, kept across a relaunch. A pass is the longest
    /// thing they do here and the app can be killed in the middle of one; the
    /// work itself is on the server, so remembering the screen is one string.
    /// Cleared when the pass ends (`finished`) and when the map takes the
    /// screen back (`SessionView`).
    private func mark() {
        Defaults.openSession = [store.topicId ?? "", node.id, phase.rawValue].joined(separator: "|")
    }

    /// What the node was when the pass opened — what `summarize` compares against.
    private let startState: NodeState
    private var summarized = false

    /// Say what the pass did to the map, once, as the map takes the screen back
    /// — by a finished pass or by the back arrow. The web toasts it as it
    /// happens; here the pass is its own screen, so it is said on the way out,
    /// and the map scrolls to the node so the learner sees it change.
    func summarize() {
        guard !summarized else { return }
        summarized = true
        let label = node.label
        let now = store.display[node.id] ?? .unknown
        guard now != startState else { return }
        let line: String? = switch now {
        case .mastered: String(localized: "“\(label)” agora está Dominado — daqui em diante, a Revisão o mantém.")
        case .shaky: String(localized: "“\(label)” ficou Instável — o mapa marca onde reforçar.")
        case .learning: String(localized: "“\(label)” está em andamento.")
        default: nil
        }
        guard let line else { return }
        store.lastChanged = node.id
        store.say(line)
    }

    /// No pass is open. Static so the view can call it as it goes away, when
    /// the model it belonged to is already on its way out.
    static func forget() { Defaults.openSession = "" }

    /// The pass to reopen on a cold launch, if the marker still names a node on
    /// the open map. Nil is the ordinary case: the learner left from the map.
    @MainActor
    static func resumable(in store: AtlasStore) -> (ConceptNode, Phase)? {
        let parts = Defaults.openSession.split(separator: "|", omittingEmptySubsequences: false)
        guard parts.count == 3, parts[0] == store.topicId ?? "",
              let node = store.graph.nodes.first(where: { $0.id == parts[1] }),
              let phase = Phase(rawValue: String(parts[2]))
        else { return nil }
        return (node, phase)
    }

    /// A day on the streak is adherence, and opening a screen is not adherence:
    /// a learner who taps a node, sees the wrong phase and backs out has done
    /// no work. Every phase that gets somewhere calls this.
    ///
    /// It is also where the node becomes Learning. That used to happen in
    /// `init`, on the reasoning that arriving is the evidence — but `isLearned`
    /// counts Learning as a *satisfied prerequisite*, so merely opening a node
    /// and backing out lit up everything downstream of it. Tapping a concept is
    /// not learning it, and it must not unlock the next one. The rule this
    /// function already stated for the streak is the right one for the map too:
    /// the first thing the learner actually does is the evidence.
    ///
    /// `markStarted` rather than a `.learning` literal: the state is derived
    /// from the ledger now, and "begun, nothing finished" is a flag that
    /// derivation takes, not a state to write over it.
    public func markWorked() {
        store.markActiveToday()
        store.markStarted(node)
    }

    /// The reading record the ladder reads back. Opening Consume is what
    /// creates it; reaching Explain is the hand-off that ends the reading.
    private func noteReading() {
        switch phase {
        case .consume: store.note(reading: node.id)
        case .explain: store.note(reading: node.id, handedOff: true)
        default: break
        }
    }

    /// Speculate one phase ahead. A learner reading a pass is exactly when the
    /// next one should be written — so by the time they tap Continue the
    /// content is a state change rather than a round trip.
    ///
    /// The phase the hand-off will open, so the warm and the tap agree.
    private func warmNext() {
        guard let next = handOff else { return }
        store.warmUp(next, for: node)
    }

    /// The rung still owed once this phase closes — `primaryPhase` over the
    /// ledger plus the phase on screen, exactly what `enterOwedPhase` opens on
    /// the web, and the only thing that decides what opens next. Not the
    /// plan's successor: a learner who jumped from the map to Perform with
    /// Consume unfinished is owed Consume. Nil — nothing owed, or the Shaky
    /// rule handing this same gate back — ends the pass.
    public var handOff: Phase? {
        let done = (store.phasesDone[node.id] ?? []) + [phase]
        let next = primaryPhase(node.plan, done, state: store.display[node.id] ?? .unknown)
        return next == phase ? nil : next
    }

    /// What a hand-off CTA says and is tinted by — the phase it opens, or
    /// "Guardar" once closing this phase learns the concept.
    public var handOffLabel: LocalizedStringKey {
        if let handOff { return "Seguir para \(handOff.label) →" }
        return learns ? "Guardar →" : "Concluir e voltar ao mapa →"
    }

    /// Closing the phase on screen finishes the concept's gates — the moment a
    /// passed Perform hands on to "Guardar".
    private var learns: Bool { lastGateMasters(node, store.phasesDone[node.id] ?? [], closing: phase) }

    public var handOffTint: Color { handOff?.tint ?? NodeState.mastered.color }

    /// The context every kind on this node shares. Built by the store, never
    /// here: a warm and the click after it address the same content only if
    /// exactly one function decides the inputs.
    public var context: [String: JSONValue] { store.context(for: node) }

    /// The phase closes and the rung still owed opens (`handOff`). With nothing
    /// owed the pass is over and the map takes the screen back.
    ///
    /// Closing the rung is what mastery is derived from — `completePhase` writes
    /// the record and lets `stateFromPlan` decide what the node now is.
    public func advance() { advance(passed: true) }

    /// "Já sei isso" (`skipKnown`), from the reading's header or its recap:
    /// straight to the proof gate under the challenge that credits the ladder,
    /// so a pass there counts as learned. A finished reading is closed first —
    /// closing a phase is what spends a challenge (`leaveConsume`).
    public func skipKnown() {
        markWorked()
        if phase == .consume, store.reading(node.id)?.finished == true { store.completePhase(node, .consume) }
        phase = store.armChallenge(node)
    }

    /// The same hand-off, for a phase that grades itself (Perform). The rung
    /// closes only on a run that cleared its own gate — reading the report is
    /// not passing the phase. A failed run leaves the session on the map with
    /// the rung open; Perform's own screen offers the fix or the re-run.
    ///
    /// A pass that learns the concept goes straight into "Guardar": the Review
    /// pass over its new cards (`onLearned` → `enterReview` on the web), then
    /// back to the map, where the next concept is the primary CTA.
    public func advance(passed: Bool) {
        markWorked()
        guard passed else {
            store.recordAttempt(node, phase, passed: false)
            return finished = true
        }
        let before = store.display[node.id]
        store.completePhase(node, phase)
        if let next = handOff { phase = next; return }
        if before != .mastered, store.states[node.id] == .mastered {
            store.warmRetain()
            guardar = true
        }
        finished = true
    }
}
