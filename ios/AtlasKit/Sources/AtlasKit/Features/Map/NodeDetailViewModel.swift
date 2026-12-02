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
        return owed
    }

    /// The gap sub-concepts split out of this node's failures, still open
    /// (`openGapIds`). Kept apart from what it unlocks.
    var openGaps: [(ConceptNode, NodeState)] {
        let shown = store.display, index = store.graph.byId
        return store.graph.edges
            .compactMap { $0.from == node.id ? index[$0.to] : nil }
            .filter { $0.gap == true }
            .map { ($0, shown[$0.id] ?? .unknown) }
    }

    /// What this node unlocks (`neighboursOf`): solid edges out, never a gap
    /// child and never a deeper level — a level is the level row's quiet offer.
    var dependents: [(ConceptNode, NodeState)] {
        let shown = store.display, index = store.graph.byId
        return store.graph.edges
            .filter { $0.from == node.id && !$0.dashed && baseIdOf($0.to) == $0.to }
            .compactMap { index[$0.to] }
            .filter { $0.gap != true }
            .map { ($0, shown[$0.id] ?? .unknown) }
    }

    /// Where a learned concept's button walks on to: the first concept it
    /// unlocks that is open to start or under way (`nextStopOf`).
    var walkOn: ConceptNode? {
        guard state == .mastered else { return nil }
        return dependents.first { $0.1 == .frontier || $0.1 == .learning }?.0
    }

    /// A finished ladder that open gaps hold off green: the button opens one.
    var gapCta: ConceptNode? {
        guard state == .learning, primaryPhase(plan, done, state: state) == nil else { return nil }
        return openGaps.first?.0
    }

    /// A reading pass opened and left part-way: sections read of sections
    /// there are (`readingProgress`). Nil once finished, or never begun.
    var reading: (read: Int, total: Int)? {
        guard let p = store.reading(node.id), !p.finished, p.total > 0 else { return nil }
        let total = max(p.total, p.idx + 1)
        return (min(p.idx + 1, total), total)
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

    /// "Ir mais fundo": hang the next level beside its base (`spawnDepth`)
    /// and hand it back for the same entry the map's CTA uses — the session
    /// asks the node's own plan what it owes. The graph write persists it.
    func goDeeper() -> ConceptNode? {
        guard let spawned = spawnDepth(store.graph, store.states, from: node.id) else { return nil }
        if spawned.graph != store.graph { store.graph = spawned.graph }
        return spawned.node
    }

    /// The web's five verbs, not one — a Shaky node whose last application
    /// *failed* is not being invited to "Começar" (`NodeDetail.tsx`).
    var actionTitle: LocalizedStringKey {
        // A part-read node's primary action is to get back into the reading,
        // whatever its state, not to start something new.
        if reading != nil { return "Retomar a leitura" }
        if let gapCta { return "Fechar lacuna · \(gapCta.label)" }
        // A concept just learned walks on to what it opened.
        if let walkOn { return "Próxima parada · \(walkOn.label) →" }
        return switch state {
        // The phase the plan opens on, as `action` opens it — not a name.
        case .frontier: "Começar · \(action?.label ?? Phase.consume.label)"
        // Named after the phase the button actually opens.
        case .learning: "Continuar · \(action?.label ?? Phase.explain.label)"
        case .shaky: "Tentar de novo · \(action?.label ?? Phase.perform.label)"
        // Always review, as on the web (`cta.mastered`): redoing a rung is the
        // spiral's own REFAZER, not the drawer's main action.
        case .mastered: "Revisar agora"
        case .gap: "Corrigir esta lacuna"
        case .unknown: "Bloqueado"
        }
    }
    var actionTint: Color {
        isGap ? NodeState.gap.color
            : walkOn != nil || gapCta != nil ? Palette.accent
            : (action?.tint ?? Palette.inkGhost)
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
            let done = current >= 0 && (phase == .retain ? reviewed : finished.contains(phase))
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
    /// Dropped when the state moves under it — `NodeDetail.tsx` resets on
    /// exactly the same change, and a nudge about a phase you no longer owe is
    /// a question about nothing.
    var pendingSkip: Phase? {
        get { skipUnder == state ? skipRaw : nil }
        set { skipRaw = newValue; skipUnder = state }
    }

    /// What the summary box says when the concept has no sentence of its own:
    /// why it is Instável, or what the state means (`stateConfidence`). A
    /// Shaky node written before its reason was recorded reads as a failed
    /// application, as on the web.
    var stateLine: LocalizedStringKey {
        switch state {
        case .shaky: (store.shakyReasons[node.id] ?? .crucibleFail).line(gate: proofGate(plan))
        case .mastered: "Compreendido, retido e aplicado em um contexto novo. Isso é domínio de verdade — mantenha-o vivo na Revisão."
        case .frontier: "Pré-requisitos cumpridos. Esta é sua fronteira — o lugar certo para começar. Comece com uma leitura curta no Consume."
        case .learning: "A compreensão está se formando. Ensine de volta em seguida para revelar as partes que você ainda está enrolando."
        case .unknown: "Bloqueado. Resolva os pré-requisitos abaixo e isso se acende na sua fronteira."
        case .gap: "Originado de uma falha detectada. Uma passagem Socrática direcionada fecha só esse subponto."
        }
    }

    /// The words on the edges, per domain (`edgeLabel`): a map read in time
    /// says what led here; a craft says what to finish first.
    var edgeLabels: (back: LocalizedStringKey, forward: LocalizedStringKey) {
        switch node.domain {
        case .interpretive: ("O que levou até aqui", "No que isso deu")
        case .craft: ("Termine isso antes", "Depois vem")
        default: (isLocked ? "Aprenda isso primeiro" : "Pré-requisitos", "Desbloqueia")
        }
    }

    /// A gap's own parent is not its prerequisite: it is "Originado de".
    var prerequisites: [(ConceptNode, NodeState)] {
        guard !isGap else { return [] }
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

    /// "Cidade · Nas colinas" — the node's two axes in atlas words, set after
    /// the state in the drawer's kicker (`withSettlement`). Nil on a gap: a
    /// sub-point of its parent has no rank or relief of its own.
    var settlement: String? {
        guard node.gap != true else { return nil }
        let rank = switch node.importance ?? .core {
        case .core: String(localized: "Cidade")
        case .working: String(localized: "Vila")
        case .peripheral: String(localized: "Aldeia")
        }
        let relief = switch node.difficulty ?? .medium {
        case .easy: String(localized: "Planície")
        case .medium: String(localized: "Nas colinas")
        case .hard: String(localized: "Nas montanhas")
        }
        return "\(rank) · \(relief)"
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
