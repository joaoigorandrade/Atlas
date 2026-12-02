import Navigation
import SwiftUI

/// A continent — the web's `ContinentScreen` at phone width: the name leads
/// the panel with its mastery and, when its maps owe cards, the mini deck;
/// then a pinboard of torn scraps two across (`ContinentBoard`) — one per map,
/// one per uncharted scope, one to add a map — and the way to dissolve it.
/// ponytail: the web draws the landmass above the panel (`continentAtlas` over
/// `Land`); the trail's terrain here lays maps out differently, so the chart is
/// left out until it is ported.
struct ContinentView: View {
    let id: String
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @EnvironmentObject private var tabs: AtlasTabNavigator
    @State private var model: ContinentViewModel?

    private static let pins = [Palette.gilt, NodeState.frontier.color, Palette.accent]

    var body: some View {
        VStack(spacing: 0) {
            TopBar {
                HStack(spacing: 10) {
                    Button { navigator.pop() } label: {
                        Text("← Seu atlas").font(.atlas(.display, 15.5)).italic().foregroundStyle(Palette.inkMuted)
                            .frame(minHeight: Metrics.tap)
                            .contentShape(.rect)
                    }
                    .pressable()
                    Text(verbatim: "◆").font(.system(size: 10)).foregroundStyle(Palette.gilt).accessibilityHidden(true)
                    Kicker("Continente", size: 11.5)
                }
            }
            if let model, let group = model.group {
                content(model, group)
            } else {
                Spacer(minLength: 0)
            }
        }
        .paper()
        .task { if model == nil { model = ContinentViewModel(store: store, id: id) } }
        // Dissolved, or its last map taken out: there is nothing left to show.
        .onChange(of: model != nil && model?.group == nil) { _, gone in if gone { navigator.pop() } }
    }

    private func content(_ model: ContinentViewModel, _ group: ContinentGroup) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                head(model, group)
                Kicker("Seus mapas", size: 11)
                board(model, group)
                dissolve(model).padding(.top, 8)
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 18)
            .padding(.bottom, 32)
        }
    }

    /// Open a member map, as the dashboard does: switch, then the map tab —
    /// off this screen, so the way back from the map is the dashboard.
    private func enter(_ map: AtlasRun, _ model: ContinentViewModel) {
        Task {
            await model.enter(map)
            navigator.popToRoot()
            tabs.switchTab(to: .map)
        }
    }

    private func head(_ model: ContinentViewModel, _ group: ContinentGroup) -> some View {
        HStack(alignment: .bottom, spacing: 16) {
            VStack(alignment: .leading, spacing: 0) {
                Kicker("Continente · \(group.members.count) mapas", tint: Palette.gilt, size: 10.5).padding(.bottom, 6)
                Text(verbatim: group.continent.name).font(.atlas(.display, 26)).foregroundStyle(Palette.ink)
                Text("\(group.mean)% dominado").font(.atlas(.serif, 13)).foregroundStyle(Palette.inkMuted)
                    .padding(.top, 4)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            // The dashboard's deck, over the continent's maps: it opens the map
            // owing the most.
            if let top = model.top, top.due > 0 {
                Button { enter(top.map, model) } label: { ReviewDeck(cards: model.due) }
                    .buttonStyle(Pressable())
                    .disabled(model.switching != nil)
                    .accessibilityLabel(Text(verbatim: model.dueLine(model.due)))
            }
        }
    }

    private enum Item {
        case member(ContinentGroup.Member)
        case scope(AtlasAPI.ScopeOffer)
        case add
    }

    private func board(_ model: ContinentViewModel, _ group: ContinentGroup) -> some View {
        let items = group.members.map(Item.member) + group.uncharted.map(Item.scope) + [.add]
        return Grid(horizontalSpacing: 14, verticalSpacing: 20) {
            ForEach(Array(stride(from: 0, to: items.count, by: 2)), id: \.self) { i in
                GridRow {
                    scrap(items[i], at: i, model)
                    if i + 1 < items.count { scrap(items[i + 1], at: i + 1, model) } else { Color.clear }
                }
            }
        }
    }

    /// One pinned scrap. Neighbours lean opposite ways and wear different pins.
    private func scrap(_ item: Item, at i: Int, _ model: ContinentViewModel) -> some View {
        Scrap(pin: Self.pins[i % Self.pins.count]) {
            VStack(alignment: .leading, spacing: 0) { cell(item, model) }
                .padding(EdgeInsets(top: 24, leading: 14, bottom: 12, trailing: 14))
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        .rotationEffect(.degrees(Double(i % 2 == 1 ? 1 : -1) * (0.3 + Double(i % 7) / 10)), anchor: .top)
    }

    @ViewBuilder
    private func cell(_ item: Item, _ model: ContinentViewModel) -> some View {
        switch item {
        case .member(let m):
            Button { enter(m.map, model) } label: {
                HStack(alignment: .top, spacing: 6) {
                    Text(verbatim: m.map.subject).font(.atlas(.serif, 14.5)).foregroundStyle(Palette.ink)
                        .lineLimit(3).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    if model.switching == m.id { AtlasPulse(size: 12) }
                }
                .frame(minHeight: Metrics.tap, alignment: .topLeading)
                .contentShape(.rect)
            }
            .buttonStyle(Pressable())
            .disabled(model.switching != nil)
            .padding(.bottom, 10)
            Spacer(minLength: 0)
            HStack(spacing: 8) {
                MasteryBar(pct: m.pct)
                Text(verbatim: "\(m.pct)%").font(.atlas(.caps, 11)).foregroundStyle(Palette.inkMuted)
                    .frame(width: 32, alignment: .trailing)
            }
            if m.due > 0 {
                Text(verbatim: model.dueLine(m.due)).font(.atlas(.serif, 12)).foregroundStyle(Palette.accent)
                    .padding(.top, 6)
            }
            Rectangle().fill(Palette.hairlineStrong).frame(height: 1).padding(.top, 10)
            QuietButton("Tirar") { Task { await model.leave(m.map) } }
                .disabled(model.busy)
        case .scope(let scope):
            Kicker("✦ Inexplorado", size: 10.5).padding(.bottom, 8)
            Text(verbatim: scope.label).font(.atlas(.serif, 15.5)).foregroundStyle(Palette.ink)
            Text(verbatim: scope.note).font(.atlas(.serif, 12)).foregroundStyle(Palette.inkMuted)
                .lineLimit(3)
                .padding(.top, 4)
                .padding(.bottom, 10)
            Spacer(minLength: 0)
            GhostButton("Mapear") { Task { await model.chart(scope) } }
        case .add:
            Kicker("Adicionar um mapa", size: 10.5).padding(.bottom, 8)
            if model.loose.isEmpty {
                Text("Todos os mapas já pertencem a um continente.")
                    .font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkMuted)
            } else {
                Menu {
                    ForEach(model.loose) { map in
                        Button { Task { await model.join(map) } } label: { Text(verbatim: map.subject) }
                    }
                } label: {
                    HStack {
                        Text("Escolha um mapa…").font(.atlas(.serif, 14)).foregroundStyle(Palette.ink)
                        Spacer(minLength: 4)
                        Image(systemName: "chevron.up.chevron.down").font(.system(size: 10)).foregroundStyle(Palette.inkMuted)
                    }
                    .padding(.horizontal, 8)
                    .frame(minHeight: Metrics.tap)
                    .boxed(Palette.card, border: Palette.hairlineStrong)
                }
                .disabled(model.busy)
            }
        }
    }

    @ViewBuilder
    private func dissolve(_ model: ContinentViewModel) -> some View {
        if model.dissolving {
            VStack(alignment: .leading, spacing: 10) {
                Text("Desfazer este continente? Os mapas continuam exatamente como estão.")
                    .font(.atlas(.serif, 13.5)).foregroundStyle(Palette.inkMuted)
                HStack(spacing: 8) {
                    GhostButton("Desfazer") { Task { await model.dissolve() } }
                        .fixedSize()
                        .disabled(model.busy)
                    QuietButton("Manter") { model.dissolving = false }
                }
            }
            .transition(.opacity)
        } else {
            QuietButton("Desfazer continente") { withAnimation(Motion.standard) { model.dissolving = true } }
        }
    }
}
