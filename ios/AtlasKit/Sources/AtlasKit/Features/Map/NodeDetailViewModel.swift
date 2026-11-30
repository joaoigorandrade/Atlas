import Observation
import SwiftUI

/// What the node drawer says about one concept: the state it displays as, how
/// far through the spiral it is, and the one action available. Reads the store,
/// writes only the "já sei isso" skip.
@Observable
@MainActor
final class NodeDetailViewModel {
    let node: ConceptNode
    let store: AtlasStore

    /// Opening the drawer is the clearest statement of intent there is:
    /// whatever phase this node is owed is about to be started, so it is
    /// written now rather than after the tap.
    func warm() {
        // A learned concept's button opens the next one, so that is what warms.
        if let walkOn { store.warmUp(store.owedPhase(walkOn), for: walkOn) } else if let action { store.warmUp(action, for: node) }
    }

    init(node: ConceptNode, store: AtlasStore) {
        self.node = node
        self.store = store
    }

    var state: NodeState { store.display[node.id] ?? .unknown }

    /// A gap node, on a row from before the pivot. The one flow spawns none,
    /// and a gap runs no plan of its own (`onPrimaryAction` returns on it).
    var isGap: Bool { state == .gap }

    /// The phases this node actually runs. Read once here rather than per row:
    /// every reading below is an index into *this* list, and the four kinds no
    /// longer run the same one.
    var plan: [Phase] { node.plan }

    /// What the learner has finished on this node, in completion order.
    var done: [Phase] { store.phasesDone[node.id] ?? [] }

    /// How far into its own plan the node is. A real review behind the node is
    /// what completes the spiral — being Mastered alone leaves Retido owed.
    ///
    /// Nothing corrects this with the reading record any more. That correction
    /// existed because the index was derived from *state*, which said Feynman on
    /// the strength of two sections read; a plan-derived index has nothing to
    /// correct, because Consume enters the ledger when the pass finishes.
    var current: Int {
        phaseIndex(plan, done, state: state, reviewed: store.reviewed.contains(node.id))
    }

    /// Only Desconhecido locks the drawer. A gap also has no phase index, but
    /// it has its own way in — the repair pass below.
    var isLocked: Bool { state == .unknown }

    /// The phase the node is owed, or nil when the ladder is finished and the
    /// only thing left is the review queue. `primaryPhase` rather than an index:
    /// a Shaky node is owed its plan's *last gate* again, not the first rung it
    /// has not ticked.
    var owed: Phase? {
        guard !isLocked else { return nil }
        // Nothing left to open is not "no action": it is the review queue, which
        // is the rung Retido names and which `NodeDetailView.open` routes to the
        // Review tab rather than into a pass.
        return primaryPhase(plan, done, state: state) ?? (plan.contains(.retain) ? .retain : nil)
    }

    /// The phase the primary action opens: whatever the node is owed. A gap
    /// has none.
    var action: Phase? {
        if isGap { return nil }
        // A mastered node with nothing due has no review to open: the Review tab
        // would say "nada vencendo" about everything but this concept. What it
        // can do is prove it again, at the gate its plan ends on.
        if state == .mastered, owed == .retain, !hasDueCard { return proofGate(plan) }
        return owed
    }

    /// This node's own cards — what "Revisar agora" can honestly promise.
    private var nodeCards: [StoredCard] { store.cards.filter { $0.nodeId == node.id } }
    var hasDueCard: Bool { dueCount > 0 }
    /// The cards the "Guardar" pass kept, and how many of them are due — two
    /// readings, shown apart: a kept deck is not a deck owed today.
    var cardCount: Int { nodeCards.count }
    var dueCount: Int { AtlasStore.due(nodeCards) }

    /// Where a learned concept's button walks on to: the first concept it
    /// unlocks that is open to start or under way. A deeper level hangs off
    /// its base by a solid edge too, but it is the level row's quiet offer,
    /// never the walk-on (`nextStopOf` over `neighboursOf`).
    var walkOn: ConceptNode? {
        guard state == .mastered else { return nil }
        let shown = store.display, index = store.graph.byId
        return store.graph.edges
            .filter { $0.from == node.id && !$0.dashed && baseIdOf($0.to) == $0.to }
            .compactMap { index[$0.to] }
            .first { $0.gap != true && (shown[$0.id] == .frontier || shown[$0.id] == .learning) }
    }

    // MARK: Levels (`DepthLevels`)

    private var base: ConceptNode? { store.graph.byId[baseIdOf(node.id)] }
    /// I · II · III for a concept the map gave deeper levels, `nil` while a
    /// level is unreached. Empty for every other node.
    var levels: [ConceptNode?] { base.map { levelsOf(store.graph, $0) } ?? [] }
    /// Which of `levels` this drawer is open on.
    var levelAt: Int { (node.depth ?? 1) - 1 }
    /// The next level's spec, while it is unreached and this one is learned.
    var deeperOffer: DepthSpec? {
        let levels = levels
        guard state == .mastered, levelAt + 1 < levels.count, levels[levelAt + 1] == nil else { return nil }
        return base?.deeper?[levelAt]
    }
    func isMastered(_ level: ConceptNode) -> Bool { store.display[level.id] == .mastered }

    /// "Subir de nível": hang the next level beside its base (`spawnDepth`)
    /// and hand it back for the same entry the map's CTA uses — the session
    /// asks the node's own plan what it owes. The graph write persists it.
    func goDeeper() -> ConceptNode? {
        guard let spawned = spawnDepth(store.graph, store.states, from: node.id) else { return nil }
        if spawned.graph != store.graph { store.graph = spawned.graph }
        return spawned.node
    }

    /// When this concept next comes back for review, if it has a card scheduled.
    var nextReview: String? {
        guard state == .mastered, !hasDueCard else { return nil }
        let dates = nodeCards.compactMap { card -> Date? in
            guard case .string(let due)? = card.fsrs.fields?["due"] else { return nil }
            return ISODate.parse(due)
        }
        guard let next = dates.min() else { return nil }
        let when = next.formatted(.relative(presentation: .named))
        return String(localized: "Próxima revisão \(when).")
    }

    /// The web's five verbs, not one — a Shaky node whose last application
    /// *failed* is not being invited to "Começar" (`NodeDetail.tsx:54-60`).
    var actionTitle: LocalizedStringKey {
        // A part-read node's primary action is to get back into the reading,
        // not to start something new.
        if state == .learning, store.reading(node.id)?.finished == false { return "Retomar a leitura" }
        // A concept just learned walks on to what it opened.
        if let walkOn { return "Próxima parada · \(walkOn.label) →" }
        return switch state {
        // The phase the plan opens on, as `action` opens it — not a name.
        case .frontier: "Começar · \(action?.label ?? Phase.consume.label)"
        // Named after the phase the button actually opens.
        case .learning: "Continuar · \(action?.label ?? Phase.explain.label)"
        case .shaky: "Tentar de novo · \(action?.label ?? Phase.perform.label)"
        case .mastered: action == .retain ? "Revisar agora" : "Refazer · \(action?.label ?? Phase.perform.label)"
        case .gap: "Corrigir esta lacuna"
        case .unknown: "Bloqueado"
        }
    }
    var actionTint: Color {
        isGap ? NodeState.gap.color : walkOn != nil ? Palette.accent : (action?.tint ?? Palette.inkGhost)
    }

    /// One row of the spiral, prepared here rather than mapped per redraw.
    struct PhaseRow: Identifiable {
        let phase: Phase
        let done: Bool
        let isCurrent: Bool
        /// Tapped ahead of what the node is owed — the nudge, not the pass.
        let isAhead: Bool
        let tint: Color
        var id: Phase { phase }
    }

    var rows: [PhaseRow] {
        let current = current, state = state, finished = done
        let reviewed = store.reviewed.contains(node.id)
        return plan.enumerated().map { index, phase in
            // Read off the *ledger*, not off the position. "Everything before
            // the current rung" was the same claim while the ladder was walked
            // strictly in order — it is not now: a learner can open any rung the
            // drawer offers, so a phase closed out of order showed as still
            // owed, which is the one thing the record exists to settle. Retido
            // is the exception it always was: review history closes it.
            let done = phase == .retain ? reviewed : finished.contains(phase)
            let isCurrent = index == current
            return PhaseRow(
                phase: phase, done: done, isCurrent: isCurrent,
                // A rung already closed is never "ahead": tapping it is a redo,
                // and the nudge would ask whether to skip something finished.
                isAhead: index > current && !done,
                tint: done ? NodeState.mastered.color : (isCurrent ? state.color : Palette.inkGhost)
            )
        }
    }

    private var skipRaw: Phase?
    private var skipUnder: NodeState?
    /// A phase tapped ahead of the one the node is owed, waiting on the nudge.
    /// Dropped when the state moves under it — `NodeDetail.tsx:199` resets on
    /// exactly the same change, and a nudge about a phase you no longer owe is
    /// a question about nothing.
    var pendingSkip: Phase? {
        get { skipUnder == state ? skipRaw : nil }
        set { skipRaw = newValue; skipUnder = state }
    }

    /// Why this node is Instável, in its own words. Nil for every other state —
    /// and for a Shaky node written before the reason was recorded, where the
    /// honest answer is to say nothing rather than to guess at a moment.
    var shakyLine: LocalizedStringKey? {
        guard state == .shaky else { return nil }
        // The gate the line sends them back to is the one its CTA opens.
        return store.shakyReasons[node.id]?.line(gate: proofGate(plan))
    }

    var prerequisites: [(ConceptNode, NodeState)] {
        let shown = store.display
        return store.graph.prerequisites(of: node.id).map { ($0, shown[$0.id] ?? .unknown) }
    }

    /// The node this gap was split out of — a dashed edge pointing in. Empty
    /// for everything that isn't a gap, since nothing else has one.
    var spawnedFrom: [(ConceptNode, NodeState)] {
        let shown = store.display, index = store.graph.byId
        return store.graph.edges
            .compactMap { $0.to == node.id && $0.dashed ? index[$0.from] : nil }
            .map { ($0, shown[$0.id] ?? .unknown) }
    }

    var headline: LocalizedStringKey { state.headline }

    /// "Meta: dominar · Difícil · ~38 min restantes" — the bar the node is held
    /// to, named as a goal rather than a bare verb, its difficulty and the work
    /// it still owes (`settlementLine` / `minutesLine` on the web).
    /// Nil on a gap: a sub-point of its parent has no rank or relief of its own.
    var cost: String? {
        guard !isGap else { return nil }
        let owed = state == .mastered ? 0 : node.minutesLeft(done)
        let relief = switch node.difficulty ?? .medium {
        case .easy: String(localized: "Fácil")
        case .medium: String(localized: "Média")
        case .hard: String(localized: "Difícil")
        }
        let bar = switch node.importance ?? .core {
        case .core: String(localized: "Meta: dominar")
        case .working: String(localized: "Meta: usar")
        case .peripheral: String(localized: "Meta: reconhecer")
        }
        return [
            bar,
            relief,
            owed > 0 ? String(localized: "~\(owed) min restantes") : nil,
        ].compactMap(\.self).joined(separator: " · ")
    }

    /// A reading known end to end leads with proving it (W3.4).
    var proving: Bool {
        provesOnSight(plan, done, state: state, reading: store.reading(node.id),
                      shaky: store.shakyReasons[node.id])
    }
    var proofLabel: String { proofGate(plan).label }

    /// "Já sei isso — provar": not the honour system. Opens the proof gate, and
    /// only a first-try pass credits the whole plan (`ledgerAfter`).
    func prove() -> Phase { store.armChallenge(node) }

    /// Any ordinary way into a phase ends a pending challenge.
    func disarm() { store.challenge = nil }
}
