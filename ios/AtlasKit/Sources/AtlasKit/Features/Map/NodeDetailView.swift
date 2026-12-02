import Navigation
import SwiftUI

/// "Detalhe do nó" — the desktop drawer as a self-sizing bottom sheet: what
/// state the node is in, what it is, where it sits in the spiral, and the one
/// action to take.
struct NodeDetailView: View {
    let node: ConceptNode
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @EnvironmentObject private var tabs: AtlasTabNavigator
    @State private var model: NodeDetailViewModel?

    /// The tallest the scrolling part may be: the screen, less the sheet's top
    /// inset, the handle strip and the dock with both of its buttons.
    private static var scrollCap: CGFloat {
        let screen = (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.screen.bounds.height ?? 800
        return max(240, screen - 290)
    }

    var body: some View {
        Group {
            if let model { content(model) } else { Color.clear.frame(height: 1) }
        }
        // Fill the detent rather than be measured by the content. Sized to its
        // content the stack ran past the sheet at the accessibility sizes and
        // took the dock with it, so there was no way to start the phase at all
        // — this is what puts the CTA back on screen. The drag indicator
        // drawing over the header is fixed below; whether the header can still
        // be scrolled off at AX sizes is a separate question and still open.
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .presentationDetents([.medium, .large])
        .drawer()
        // Keyed on the node: SwiftUI reuses a sheet's view across two
        // presentations of the same route, and a stale model would draw the
        // previous node's spiral against this one's name.
        .task(id: node.id) {
            model = NodeDetailViewModel(node: node, store: store)
            model?.warm()
        }
    }

    @ViewBuilder
    private func content(_ model: NodeDetailViewModel) -> some View {
        VStack(spacing: 0) {
            // The strip the system draws the drag indicator into. A sibling of
            // the scroll view, not an inset on it: scroll content is *meant* to
            // pass under a safe-area inset, which is exactly the thing being
            // stopped here — scrolled a little, the node's summary had the
            // handle sitting on the words.
            Color.clear.frame(height: 22)
            // At AX sizes the header, the spiral and the chips are taller than
            // any sheet — without this the dock is pushed off the screen.
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    header(model)
                    if !model.levels.isEmpty { levels(model) }
                    if model.isGap { repair(model) } else { spiral(model) }

                    // Open gaps, then what comes before and after — named per
                    // domain, and on a locked node the way in.
                    let labels = model.edgeLabels
                    chips("Lacunas abertas · geradas por falhas", model.openGaps)
                    chips(labels.back, model.prerequisites)
                    chips(labels.forward, model.dependents)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.gutter)
                .padding(.bottom, 20)
            }
            // The navigator sizes every sheet to its content (`fixedSize`), and
            // a scroll view's content size is all of it: a twelve-rung plan ran
            // past the sheet at both ends — the title under the handle, the dock
            // off the bottom. Capping the scroll's height to what the screen
            // leaves around the dock is what makes it scroll instead.
            .frame(maxHeight: Self.scrollCap)

            Dock {
                if model.proving {
                    // Every section known before it was read: the ladder is
                    // re-teaching, so proving it leads (W3.4).
                    CTAButton("Você já sabia tudo — prove no \(model.proofLabel) →", tint: model.actionTint) {
                        start(model.prove())
                    }
                    if let owed = model.owed {
                        GhostButton("Seguir a escada · \(owed.label)") { primary(model) }
                    } else {
                        GhostButton("Seguir a escada") { primary(model) }
                    }
                } else {
                    CTAButton(model.actionTitle, tint: model.actionTint) { primary(model) }
                        .disabled(model.isLocked)
                    // The faster lever, proven rather than claimed: straight to
                    // the proof gate. Frontier only, so a failed proof can't be
                    // re-armed for a second try at the same problem.
                    if model.state == .frontier {
                        GhostButton("Eu já sei isso — provar") { start(model.prove()) }
                    }
                }
            }
        }
    }

    private func header(_ model: NodeDetailViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            // The same mark the map draws this concept with, ring and all, so
            // the phases below have a picture above them.
            HStack(spacing: 14) {
                NodeSeal(node: node, state: model.state, done: model.done)
                    .overlay(alignment: .bottomTrailing) {
                        if model.state == .mastered {
                            WaxSeal().frame(width: 24, height: 24).offset(x: 8, y: 6)
                        }
                    }
                VStack(alignment: .leading, spacing: 4) {
                    if let settlement = model.settlement {
                        Kicker("\(Text(model.headline)) · \(settlement)", tint: model.state.color, size: 10.5)
                    } else {
                        Kicker(model.headline, tint: model.state.color, size: 10.5)
                    }
                    Text(verbatim: node.label)
                        .font(.atlas(.display, model.isGap ? 22 : 27))
                        .italic(model.isGap)
                        .foregroundStyle(Palette.ink)
                }
            }

            // What this concept *is*; copy about the state only stands in
            // when the concept has no sentence of its own.
            Group {
                if let summary = node.summary?.trimmingCharacters(in: .whitespacesAndNewlines), !summary.isEmpty {
                    Text(verbatim: summary)
                } else {
                    Text(model.stateLine)
                }
            }
            .font(.atlas(.serif, 16))
            .foregroundStyle(Palette.inkSoft)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.leading, 15).padding(.vertical, 2)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(alignment: .leading) { Rectangle().fill(model.state.color).frame(width: 2) }
            .padding(.top, 16)
        }
    }

    /// A titled row of concept chips, or nothing when there are none.
    @ViewBuilder
    private func chips(_ title: LocalizedStringKey, _ items: [(ConceptNode, NodeState)]) -> some View {
        if !items.isEmpty {
            Kicker(title).padding(.top, 22)
            FlowChips(items, open: reopen).padding(.top, 10)
        }
    }

    @ViewBuilder
    private func spiral(_ model: NodeDetailViewModel) -> some View {
        Kicker("Espiral de fases").padding(.top, 22)
        VStack(spacing: 2) {
            ForEach(Array(model.rows.enumerated()), id: \.element.id) { i, one in row(one, first: i == 0, model) }
        }
        // The route: one line through every station, inked as far as the
        // learner has walked it. The stations sit on top of it.
        .background(alignment: .topLeading) {
            let walked = CGFloat(max(model.current, 0)) / CGFloat(max(model.plan.count - 1, 1))
            GeometryReader { geo in
                let length = max(geo.size.height - 46, 0)
                ZStack(alignment: .top) {
                    Rectangle().fill(Palette.hairlineStrong).frame(width: 2, height: length)
                    Rectangle().fill(NodeState.mastered.color).frame(width: 2, height: length * min(walked, 1))
                        .frame(height: length, alignment: .top)
                }
                .offset(x: 4 + 11 - 1, y: 23)
            }
            .animation(Motion.enter, value: walked)
            .accessibilityHidden(true)
        }
        .padding(.top, 10)
        .animation(Motion.enter, value: model.pendingSkip)

        if let pendingSkip = model.pendingSkip, let owed = model.owed {
            nudge(skipping: owed, to: pendingSkip, model).padding(.top, 12)
        }
    }

    /// I · II · III, and the quiet way into the next level once this one is
    /// learned (`DepthLevels.tsx`). A level is bonus: nothing here nudges.
    @ViewBuilder
    private func levels(_ model: NodeDetailViewModel) -> some View {
        Kicker("Níveis").padding(.top, 22)
        HStack(spacing: 6) {
            ForEach(Array(model.levels.enumerated()), id: \.offset) { i, level in
                let roman = ["I", "II", "III"][i], selected = i == model.levelAt
                Button { if let level, level.id != node.id { reopen(level) } } label: {
                    Text(verbatim: roman)
                        .font(.atlas(.display, 15, weight: selected ? .semibold : .regular))
                        .foregroundStyle(level == nil ? Palette.inkGhost : Palette.ink)
                        .frame(minWidth: Metrics.tap, minHeight: Metrics.tap)
                        // Learned is the fill, open the frame — two channels, since
                        // the dark accent and the learned green are nearly one colour.
                        .background(level.map(model.isMastered) == true ? Palette.successBg : Palette.card,
                                    in: .rect(cornerRadius: 7))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7)
                                .strokeBorder(selected ? Palette.accent : Palette.hairlineStrong, lineWidth: selected ? 2 : 1)
                        }
                }
                .pressable()
                .disabled(level == nil)
                .accessibilityLabel(Text("Nível \(roman)"))
                .accessibilityValue(Text(verbatim: level?.label ?? ""))
                .accessibilityHint(level == nil ? Text("Alcançado indo mais fundo") : Text(verbatim: ""))
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(.top, 10)

        if let offer = model.deeperOffer {
            GhostButton("Ir mais fundo · Nível \(["I", "II", "III"][model.levelAt + 1])") {
                if let next = model.goDeeper() { navigator.navigate(to: .session(next, phase: nil)) }
            }
            .padding(.top, 12)
            Text(verbatim: offer.summary)
                .font(.atlas(.serif, 14))
                .foregroundStyle(Palette.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8)
        }
    }

    /// A gap has no spiral to walk: one Socratic pass closes it, and saying so
    /// is the whole panel. Mirrors `NodeDetail.tsx:340-379`.
    @ViewBuilder
    private func repair(_ model: NodeDetailViewModel) -> some View {
        let tint = model.state.color
        Kicker("Reparo direcionado").padding(.top, 22)
        HStack(spacing: 12) {
            Text(verbatim: "→")
                .font(.atlas(.serif, 13.5))
                .foregroundStyle(tint)
                .frame(width: 22, height: 22)
                .background(tint.opacity(0.14), in: .circle)
                .overlay { Circle().strokeBorder(tint, lineWidth: 1) }
            Text("Passagem socrática").font(.atlas(.serif, 16, weight: .semibold)).foregroundStyle(Palette.ink)
            Spacer(minLength: 0)
            Kicker("uma passagem · fecha esta lacuna", tint: Palette.inkMuted)
        }
        .padding(.horizontal, 15).padding(.vertical, 13)
        .frame(minHeight: Metrics.tap)
        .background(Palette.card, in: .rect(cornerRadius: 3))
        .overlay { RoundedRectangle(cornerRadius: 3).strokeBorder(tint.opacity(0.2), lineWidth: 1) }
        .padding(.top, 10)

        chips("Originado de", model.spawnedFrom)
    }

    /// A prerequisite chip: the drawer turns to that concept in place.
    private func reopen(_ other: ConceptNode) {
        navigator.openSheet(.nodeDetail(other))
    }

    /// The spiral is pushed from the map, never entered from a tab — a pass is
    /// not a destination without a node. `navigate` dismisses the drawer on the
    /// way, which is why there is no `onDismiss` dance left here.
    private func start(_ phase: Phase? = nil) {
        navigator.navigate(to: .session(node, phase: phase))
    }

    /// The dock's action is the same action a row is: naming Retido and then
    /// opening the Crisol is the one thing this button must never do.
    private func primary(_ model: NodeDetailViewModel) {
        // A part-read reading resumes, whatever the plan says comes next —
        // the button says "Retomar a leitura" (`onPrimaryAction`).
        if model.reading != nil, !model.isGap { return open(.consume, model) }
        if let next = model.walkOn ?? model.gapCta { return reopen(next) }
        guard let phase = model.action else { return }
        open(phase, model)
    }

    /// Done phases are green, the current one carries the node's colour, later
    /// ones read as inert but still answer: tapping ahead asks first. Mirrors
    /// the web's phase list — every row of an unlocked node is a button.
    private func row(_ row: NodeDetailViewModel.PhaseRow, first: Bool, _ model: NodeDetailViewModel) -> some View {
        // How far into the reading, on the reading's own row.
        let reading = first ? model.reading : nil
        return HStack(spacing: 12) {
            Text(verbatim: row.done ? "✓" : row.isCurrent ? "→" : "·")
                .font(.atlas(.serif, 13.5))
                .foregroundStyle(row.tint)
                .frame(width: 22, height: 22)
                // Opaque, so the route line passes behind the station.
                .background(row.done ? Palette.successBg : row.isCurrent ? Palette.amberBg : Palette.paper, in: .circle)
                .overlay { Circle().strokeBorder(row.done || row.isCurrent ? row.tint : Palette.hairlineStrong, lineWidth: 1) }
            Text(verbatim: row.phase.label)
                .font(.atlas(.serif, 16.5, weight: row.isCurrent ? .semibold : .regular))
                .foregroundStyle(row.done || row.isCurrent ? Palette.ink : Palette.inkGhost)
            Spacer(minLength: 0)
            if let reading {
                Kicker("\(reading.read) de \(reading.total) lidas", tint: Palette.inkMuted)
            } else if row.isCurrent {
                Kicker("próximo", tint: model.state.color)
            } else if row.done {
                Kicker("refazer", tint: Palette.inkGhost)
            }
        }
        .frame(minHeight: 46)
        .padding(.horizontal, 4)
        .contentShape(.rect)
        // One element, read as a button: VoiceOver read the glyph, the name and
        // the kicker as three things, none of them saying it could be opened.
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .onTapGesture {
            guard model.current >= 0 else { return }
            if row.isAhead { model.pendingSkip = row.phase } else { open(row.phase, model) }
        }
    }

    /// The one way into a phase from this drawer. Retido is the review rather
    /// than a pass — the same fork `onPhaseAction` takes on the web.
    private func open(_ phase: Phase, _ model: NodeDetailViewModel) {
        model.pendingSkip = nil
        model.disarm()
        if phase == .retain {
            navigator.dismissSheet()
            tabs.switchTab(to: .review)
        } else {
            start(phase)
        }
    }

    /// Tapping past the recommended phase is allowed — it is asked about once,
    /// naming what would be skipped, and the learner decides. `useSpiral`'s
    /// state bump on the way through is already `SessionViewModel`'s job.
    private func nudge(skipping owed: Phase, to target: Phase, _ model: NodeDetailViewModel) -> some View {
        VStack(alignment: .leading, spacing: 11) {
            Text(owed.skipNudge)
                .font(.atlas(.serif, 15))
                .foregroundStyle(Palette.amberInk)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 8) {
                Button { open(owed, model) } label: {
                    Text("Fazer \(owed.label) primeiro")
                        .font(.atlas(.serif, 14.5, weight: .semibold))
                        .foregroundStyle(Palette.accentInk)
                        .padding(.horizontal, 13)
                        .frame(minHeight: Metrics.tap)
                        .background(Palette.accent, in: .rect(cornerRadius: 3))
                }
                .pressable()
                Button { open(target, model) } label: {
                    Text("Pular para \(target.label) →")
                        .font(.atlas(.serif, 14.5))
                        .foregroundStyle(Palette.amberInk)
                        .underline()
                        .padding(.horizontal, 13)
                        .frame(minHeight: Metrics.tap)
                        .contentShape(.rect)
                }
                .pressable()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 15).padding(.vertical, 13)
        .background(Palette.amberBg, in: .rect(cornerRadius: 3))
        .overlay { RoundedRectangle(cornerRadius: 3).strokeBorder(Palette.amberInk.opacity(0.25), lineWidth: 1) }
        .transition(.opacity.combined(with: .move(edge: .top)))
    }
}

/// Prerequisite chips wrap — there are two on one node and five on another.
/// A grid gives every chip the widest one's width; chips are the width of
/// their own word, so this is the one place a `Layout` earns itself.
struct FlowChips: View {
    private let items: [(ConceptNode, NodeState)]
    /// Each chip opens its concept: on a locked node they are the way in.
    private let open: (ConceptNode) -> Void
    init(_ items: [(ConceptNode, NodeState)], open: @escaping (ConceptNode) -> Void) {
        self.items = items; self.open = open
    }
    var body: some View {
        Flow(spacing: 7) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                Button { open(item.0) } label: {
                    Chip(verbatim: item.0.label, dot: item.1.color)
                        .frame(minHeight: Metrics.tap)
                        .contentShape(.rect)
                }
                .pressable()
                .accessibilityHint(Text("Abrir o conceito"))
            }
        }
    }
}

/// Left-aligned wrapping row — `flex-wrap: wrap` and nothing else.
struct Flow: Layout {
    var spacing: CGFloat = 7

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = rows(subviews, width: proposal.width ?? .infinity)
        let height = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(0, rows.count - 1))
        return CGSize(width: proposal.width ?? rows.map(\.width).max() ?? 0, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in rows(subviews, width: bounds.width) {
            var x = bounds.minX
            for item in row.items {
                subviews[item].place(at: CGPoint(x: x, y: y), anchor: .topLeading, proposal: .unspecified)
                x += subviews[item].sizeThatFits(.unspecified).width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row { var items: [Int] = []; var width: CGFloat = 0; var height: CGFloat = 0 }

    private func rows(_ subviews: Subviews, width limit: CGFloat) -> [Row] {
        var rows = [Row()]
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let used = rows[rows.count - 1].width
            if used > 0, used + size.width > limit { rows.append(Row()) }
            var row = rows[rows.count - 1]
            row.items.append(index)
            row.width += size.width + (row.items.count > 1 ? spacing : 0)
            row.height = max(row.height, size.height)
            rows[rows.count - 1] = row
        }
        return rows
    }
}
