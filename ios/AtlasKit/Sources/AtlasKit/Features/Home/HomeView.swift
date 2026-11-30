import Navigation
import SwiftUI

/// "Início" — the web dashboard at phone width (`DashboardScreen`): the
/// masthead, then the sections as folios side by side, one screen each,
/// swiped or tapped from their own tab row instead of scrolled down — Hoje
/// (the greeting, the frontier pinned beside today's deck, today across every
/// map), Mapas, and Continentes once there are any. A voyage passes behind.
public struct HomeView: View {
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var tabs: AtlasTabNavigator
    @State private var model: HomeViewModel?

    public init() {}

    public var body: some View {
        Group {
            if let model { content(model) } else { Color.clear }
        }
        .background { Voyage() }
        .paper()
        .task {
            if model == nil { model = HomeViewModel(store: store) }
            model?.warm()
        }
    }

    private func content(_ model: HomeViewModel) -> some View {
        @Bindable var model = model
        let folios: [LocalizedStringKey] = model.continents.isEmpty ? ["Hoje", "Mapas"] : ["Hoje", "Mapas", "Continentes"]
        return VStack(spacing: 0) {
            // The web's masthead: the rose, the streak in words, the avatar.
            TopBar {
                RoseMark()
            } trailing: {
                HStack(spacing: 10) {
                    HStack(spacing: 7) {
                        Circle().fill(Palette.gilt).frame(width: 8, height: 8)
                            .shadow(color: Palette.gilt.opacity(0.6), radius: 4)
                        Text("\(model.streak) dias de sequência")
                            .font(.atlas(.serif, 14))
                            .foregroundStyle(Palette.inkMuted)
                            // A day landing on the streak is a reward moment,
                            // and the design's one springy token pays for it.
                            .contentTransition(.numericText())
                            .animation(Motion.spring, value: model.streak)
                    }
                    Button { tabs.switchTab(to: .profile) } label: { Avatar(model.email) }
                        .accessibilityLabel("Abrir o perfil")
                }
            }

            // The folios' own tab row (`Folios.tsx`).
            HStack(spacing: 22) {
                ForEach(folios.indices, id: \.self) { i in
                    Button { withAnimation(Motion.standard) { model.folio = i } } label: {
                        Text(folios[i])
                            .font(.atlas(.caps, 14))
                            .tracking(0.56)
                            .foregroundStyle(model.folio == i ? Palette.ink : Palette.inkFaint)
                            .padding(.top, 12)
                            .padding(.bottom, 9)
                            .overlay(alignment: .bottom) {
                                Rectangle().fill(model.folio == i ? Palette.ink : .clear).frame(height: 2)
                            }
                    }
                    .pressable()
                    .accessibilityAddTraits(model.folio == i ? .isSelected : [])
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Metrics.gutter)
            .background(Palette.paper)
            .overlay(alignment: .bottom) { Rectangle().fill(Palette.hairline).frame(height: 1) }

            TabView(selection: $model.folio) {
                folio { todayPage(model) }.tag(0)
                folio { mapsPage(model) }.tag(1)
                if !model.continents.isEmpty {
                    folio {
                        VStack(spacing: 8) {
                            ForEach(model.continents) { continentPlate($0, model) }
                        }
                    }
                    .tag(2)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .animation(Motion.standard, value: model.maps.map(\.subject))
            .animation(Motion.standard, value: model.maps.map(\.continent))
            .animation(Motion.standard, value: model.folded)
        }
        // The × on a map tile excludes it. The map, its mastery states, its
        // cards and everything generated for it are one row, and the delete
        // takes all of it — so it is asked about first, like the account is.
        .alert(model.deleteAsk, isPresented: model.isConfirmingDelete) {
            Button("Manter", role: .cancel) { model.cancelDelete() }
            Button("Excluir", role: .destructive) { Task { await model.delete() } }
        } message: {
            Text("O mapa, seus estados de domínio, seus cartões e tudo que foi gerado para ele são apagados. Sua sequência permanece. Não dá para desfazer.")
        }
        .alert(model.dissolveAsk, isPresented: model.isConfirmingDissolve) {
            Button("Manter", role: .cancel) {}
            Button("Desfazer", role: .destructive) { Task { await model.dissolve() } }
        } message: {
            Text("Os mapas continuam em Seus mapas; só o agrupamento some.")
        }
        .alert("Nome do continente", isPresented: model.isNaming) {
            TextField("Nome do continente", text: Bindable(model).draftName)
            Button("Cancelar", role: .cancel) {}
            Button("Salvar") { Task { await model.saveName() } }
        }
    }

    /// A continent: a header that folds, its member maps as rows, and the land
    /// still uncharted — each one tap from being built into it.
    private func continentPlate(_ group: HomeViewModel.ContinentGroup, _ model: HomeViewModel) -> some View {
        let folded = model.folded.contains(group.continent.id)
        return VStack(spacing: 0) {
            HStack(spacing: 4) {
                Button { model.toggleFold(group.continent.id) } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(Palette.inkFaint)
                            .rotationEffect(.degrees(folded ? 0 : 90))
                        VStack(alignment: .leading, spacing: 0) {
                            Kicker("Continente", tint: Palette.amberInk)
                            Text(verbatim: group.continent.name).font(.atlas(.display, 17)).foregroundStyle(Palette.ink)
                        }
                        Spacer(minLength: 0)
                        if folded {
                            Text(verbatim: "\(group.maps.count)").font(.atlas(.caps, 13)).foregroundStyle(Palette.inkFaint)
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: Metrics.tap, alignment: .leading)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityValue(folded ? Text("Recolhido") : Text("Aberto"))
                Menu {
                    Button("Renomear", systemImage: "pencil") { model.startRename(group.continent) }
                    Button("Desfazer o continente", systemImage: "square.split.2x1", role: .destructive) {
                        model.askToDissolve(group.continent)
                    }
                } label: {
                    Image(systemName: "ellipsis").foregroundStyle(Palette.inkMuted)
                        .frame(width: Metrics.tap, height: Metrics.tap)
                }
                .accessibilityLabel("Opções do continente")
            }
            .padding(.leading, 12)
            .padding(.vertical, 4)

            if !folded {
                ForEach(group.maps) { map in
                    Divider().overlay(Palette.hairline)
                    Button {
                        Task {
                            await model.open(map)
                            tabs.switchTab(to: .map)
                        }
                    } label: {
                        HStack(spacing: 10) {
                            Text(verbatim: map.subject).font(.atlas(.serif, 16.5)).foregroundStyle(Palette.ink)
                                .lineLimit(1)
                            if model.switching == map.id { AtlasPulse(size: 14) }
                            Spacer(minLength: 8)
                            Text("\(Int((map.mastered * 100).rounded()))% dominado")
                                .font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkMuted)
                        }
                        .padding(.horizontal, 14)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .contentShape(.rect)
                    }
                    .buttonStyle(Pressable())
                    .disabled(model.switching != nil)
                    .contextMenu { mapActions(map, model) }
                }
                ForEach(group.uncharted, id: \.label) { scope in
                    Divider().overlay(Palette.hairline)
                    Button { Task { await model.chart(scope, in: group.continent) } } label: {
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 1) {
                                Kicker("Terra inexplorada")
                                Text(verbatim: scope.label).font(.atlas(.serif, 16.5)).foregroundStyle(Palette.inkSoft)
                                    .lineLimit(1)
                            }
                            Spacer(minLength: 0)
                            Text("Mapear →").font(.atlas(.serif, 15, weight: .semibold)).foregroundStyle(Palette.amberInk)
                        }
                        .padding(.horizontal, 14)
                        .frame(maxWidth: .infinity, minHeight: 56)
                        .contentShape(.rect)
                    }
                    .pressable()
                }
            }
        }
        .background(Palette.card)
        .plate()
    }

    /// One folio: a screen of its own. ponytail: it scrolls only as the
    /// fallback for a long map list or a short screen — split Mapas into more
    /// folios if that turns out common.
    private func folio<Page: View>(@ViewBuilder _ page: () -> Page) -> some View {
        ScrollView {
            page()
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 18)
                .padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
    }

    // MARK: - Hoje

    private func todayPage(_ model: HomeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            // On bare paper, so the turning rose never runs through the words.
            VStack(alignment: .leading, spacing: 10) {
                Kicker(verbatim: model.today, size: 11)
                Text(verbatim: model.greeting)
                    .font(.atlas(.display, 30))
                    .foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .background { Palette.paper.padding(-8).blur(radius: 8) }
            .padding(.bottom, 16)
            .setIn(0)

            // The frontier, and today's review standing beside it as a deck.
            HStack(alignment: .top, spacing: 12) {
                Button { tabs.switchTab(to: .map) } label: { frontierScrap(model) }
                    .buttonStyle(Pressable())
                reviewDeck(model)
            }
            .padding(.bottom, 20)
            .setIn(1)

            if !model.dayPlan.isEmpty { todayPlan(model).setIn(2) }
        }
    }

    /// `HeroCard` on the phone: the kicker in amber with its gilt light, the
    /// concept, two lines on it, and the way to the map.
    private func frontierScrap(_ model: HomeViewModel) -> some View {
        Scrap(pin: Palette.gilt) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) {
                    Circle().fill(Palette.gilt).frame(width: 7, height: 7)
                        .shadow(color: Palette.gilt.opacity(0.6), radius: 4)
                    Kicker("Sua fronteira", tint: Palette.amberInk, size: 10.5)
                }
                .padding(.bottom, 6)
                Text(verbatim: model.frontierTitle)
                    .font(.atlas(.serif, 19))
                    .foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.leading)
                    .padding(.bottom, 6)
                Text(verbatim: model.frontierBody)
                    .font(.atlas(.serif, 13.5))
                    .foregroundStyle(Palette.inkMuted)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                    .padding(.bottom, 8)
                Text("Abrir o mapa →").font(.atlas(.serif, 13.5, weight: .semibold)).foregroundStyle(Palette.amberInk)
            }
            .padding(EdgeInsets(top: 20, leading: 18, bottom: 16, trailing: 24))
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// Today's review: every map's due cards added up. Review deals one map
    /// at a time, so the tap opens the map with the most waiting — switching
    /// to it first when it is not the open one.
    private func reviewDeck(_ model: HomeViewModel) -> some View {
        Button {
            Task {
                if let target = model.reviewTarget, !model.isOpen(target) { await model.open(target) }
                tabs.switchTab(to: .review)
            }
        } label: {
            ReviewDeck(cards: model.dueTotal, label: "Revisão de hoje", caption: model.deckCaption, cta: "Revisar →")
        }
        .buttonStyle(Pressable())
        .disabled(model.switching != nil)
    }

    /// Today across every map (W4.6): each row opens its map.
    private func todayPlan(_ model: HomeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Kicker("Hoje, em todos os seus mapas", tint: Palette.accent, size: 10.5).padding(.bottom, 2)
            ForEach(model.dayPlan) { item in
                Button {
                    Task {
                        if let map = model.maps.first(where: { $0.subject == item.subject }) {
                            await model.open(map)
                            tabs.switchTab(to: .map)
                        }
                    }
                } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(verbatim: item.subject).font(.atlas(.serif, 18)).foregroundStyle(Palette.ink)
                                .lineLimit(1)
                            Text(verbatim: model.line(item)).font(.atlas(.serif, 13.5))
                                .foregroundStyle(Palette.inkMuted)
                        }
                        Spacer(minLength: 8)
                        Text(verbatim: "~\(item.minutes) min").font(.atlas(.caps, 12)).foregroundStyle(Palette.inkFaint)
                    }
                    .padding(.vertical, 12)
                    .padding(.horizontal, 4)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(.rect)
                }
                .buttonStyle(Pressable())
                .disabled(model.switching != nil)
                Divider().overlay(Palette.hairline)
            }
        }
    }

    // MARK: - One map

    // MARK: - Mapas

    private func mapsPage(_ model: HomeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline) {
                Text("Seus mapas").font(.atlas(.serif, 22)).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                newMapButton(model)
            }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)],
                      alignment: .leading, spacing: 10) {
                ForEach(model.looseMaps) { mapCard($0, model) }
            }
        }
        .setIn(0)
    }

    /// One saved map as the web's phone tile (`MapCard compact`): its size,
    /// the quiet × that excludes it, its name, the bar, and the mastery. The
    /// open one is edged in the frontier's colour. Tapping another switches
    /// the whole store onto it first, which is a round trip, so the tile says so.
    private func mapCard(_ map: AtlasRun, _ model: HomeViewModel) -> some View {
        let pct = Int((map.mastered * 100).rounded())
        return Button {
            Task {
                await model.open(map)
                tabs.switchTab(to: .map)
            }
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Kicker(verbatim: model.goalLabel(map))
                    Spacer(minLength: 4)
                    if model.switching == map.id { AtlasPulse(size: 14) }
                }
                .padding(.trailing, 22)
                .padding(.bottom, 8)
                Text(verbatim: map.subject)
                    .font(.atlas(.serif, 16))
                    .foregroundStyle(Palette.ink)
                    .lineLimit(3)
                    .multilineTextAlignment(.leading)
                    .frame(maxHeight: .infinity, alignment: .topLeading)
                    .padding(.bottom, 12)
                Capsule().fill(Palette.cardAlt).frame(height: 6)
                    .overlay(alignment: .leading) {
                        GeometryReader { geo in
                            Capsule().fill(Palette.accent).frame(width: geo.size.width * map.mastered)
                        }
                    }
                    .padding(.bottom, 9)
                Text("\(pct)% dominado").font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkMuted)
            }
            .padding(EdgeInsets(top: 14, leading: 14, bottom: 12, trailing: 14))
            .frame(maxWidth: .infinity, minHeight: 132, alignment: .topLeading)
            .boxed(Palette.card, border: model.isOpen(map) ? NodeState.frontier.color.opacity(0.35) : Palette.hairlineStrong)
            .contentShape(.rect)
        }
        .buttonStyle(Pressable())
        .disabled(model.switching != nil)
        .overlay(alignment: .topTrailing) {
            Button { model.askToDelete(map) } label: {
                Text(verbatim: "×").font(.atlas(.sans, 16)).foregroundStyle(Palette.inkGhost)
                    .frame(width: Metrics.tap, height: Metrics.tap)
            }
            .pressable()
            .accessibilityLabel("Excluir este tópico")
        }
        .contextMenu { mapActions(map, model) }
        .accessibilityValue(model.isOpen(map) ? Text("Em andamento") : Text(verbatim: ""))
    }

    @ViewBuilder
    private func mapActions(_ map: AtlasRun, _ model: HomeViewModel) -> some View {
        if map.continent != nil {
            Button("Sair do continente", systemImage: "arrow.up.forward.square") {
                Task { await model.move(map, to: nil) }
            }
        } else {
            Menu("Adicionar a um continente", systemImage: "square.stack.3d.up") {
                ForEach(model.continents) { group in
                    Button { Task { await model.move(map, to: group.continent) } } label: {
                        Text(verbatim: group.continent.name)
                    }
                }
                Button("Novo continente…", systemImage: "plus") { model.startContinent(with: map) }
            }
        }
        Button("Excluir este tópico", systemImage: "trash", role: .destructive) {
            model.askToDelete(map)
        }
    }

    /// Clearing the run is what shows onboarding, so there is nowhere to
    /// navigate to — the shell swaps itself out from under this screen. A link
    /// beside the "Seus mapas" heading, where the web keeps it.
    private func newMapButton(_ model: HomeViewModel) -> some View {
        Button { Task { await model.newMap() } } label: {
            Text("+ Novo mapa")
                .font(.atlas(.sans, 13.5))
                .foregroundStyle(Palette.accent)
                .frame(minHeight: Metrics.tap)
                .contentShape(.rect)
        }
        .pressable()
    }
}
