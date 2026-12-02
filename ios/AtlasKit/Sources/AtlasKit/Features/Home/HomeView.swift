import Navigation
import SwiftUI

/// "Início" — the web dashboard at phone width (`DashboardScreen`): the
/// masthead, then the sections as folios side by side, one screen each,
/// swiped or tapped from their own tab row instead of scrolled down — Hoje
/// (the greeting, the frontier pinned beside today's deck, today across every
/// map), Mapas, and Continentes once there is a continent or two loose maps
/// to found one from. A voyage passes behind.
public struct HomeView: View {
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var tabs: AtlasTabNavigator
    @EnvironmentObject private var navigator: AtlasNavigator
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
        let folios: [LocalizedStringKey] = model.hasShelf ? ["Hoje", "Mapas", "Continentes"] : ["Hoje", "Mapas"]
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
                if model.hasShelf { folio { shelf(model) }.tag(2) }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .animation(Motion.standard, value: model.maps.map(\.subject))
            .animation(Motion.standard, value: model.maps.map(\.continent))
            .animation(Motion.standard, value: model.founding)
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

    /// Today's review: the open map's due cards, and the way into them.
    private func reviewDeck(_ model: HomeViewModel) -> some View {
        Button { tabs.switchTab(to: .review) } label: {
            ReviewDeck(cards: model.due, label: "Revisão de hoje", caption: model.deckCaption, cta: "Revisar →")
        }
        .buttonStyle(Pressable())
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
                link("+ Novo mapa") { Task { await model.newMap() } }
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
                MasteryBar(pct: pct, height: 6).padding(.bottom, 9)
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
        .accessibilityValue(model.isOpen(map) ? Text("Em andamento") : Text(verbatim: ""))
    }

    /// A link beside a folio's heading, where the web keeps "+ Novo mapa" and
    /// "+ Novo continente". "+ Novo mapa" clears the run, which is what shows
    /// onboarding — the shell swaps itself out from under this screen.
    private func link(_ title: LocalizedStringKey, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.atlas(.sans, 13.5))
                .foregroundStyle(Palette.accent)
                .frame(minHeight: Metrics.tap)
                .contentShape(.rect)
        }
        .pressable()
    }

    // MARK: - Continentes

    /// `ContinentShelf`: the continents as torn charts pinned to the page, each
    /// opening its own screen, and the way to found a new one.
    private func shelf(_ model: HomeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline) {
                Text("Seus continentes").font(.atlas(.serif, 22)).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                if !model.founding { link("+ Novo continente") { model.founding = true } }
            }
            if model.founding { foundingForm(model) }
            VStack(spacing: 24) {
                ForEach(Array(model.continents.enumerated()), id: \.element.id) { i, group in
                    Button { navigator.navigate(to: .continent(group.id)) } label: { continentPlate(group, index: i, model) }
                        .buttonStyle(Pressable())
                }
            }
            .padding(.top, 6)
        }
        .setIn(0)
    }

    /// A name and the maps it gathers — at least two not in a continent yet.
    private func foundingForm(_ model: HomeViewModel) -> some View {
        @Bindable var model = model
        return VStack(alignment: .leading, spacing: 0) {
            if model.looseMaps.count < 2 {
                Text("Um continente precisa de pelo menos dois mapas que ainda não estejam em um.")
                    .font(.atlas(.serif, 14)).foregroundStyle(Palette.inkMuted)
                    .padding(.bottom, 12)
            } else {
                Kicker("Dê um nome ao continente", size: 11).padding(.bottom, 8)
                TextField("ex.: Matemática para aprendizado de máquina", text: $model.foundName)
                    .font(.atlas(.serif, 18))
                    .foregroundStyle(Palette.ink)
                    .padding(.vertical, 6)
                    .overlay(alignment: .bottom) { Rectangle().fill(Palette.rule).frame(height: 1) }
                    .padding(.bottom, 16)
                Text("Reúna pelo menos dois dos seus mapas:").font(.atlas(.serif, 13.5)).foregroundStyle(Palette.inkMuted)
                    .padding(.bottom, 4)
                ForEach(model.looseMaps) { map in
                    let on = model.picked.contains(map.id)
                    Button { model.togglePick(map) } label: {
                        HStack(spacing: 8) {
                            Image(systemName: on ? "checkmark.square.fill" : "square")
                                .foregroundStyle(on ? Palette.accent : Palette.inkMuted)
                            Text(verbatim: map.subject).font(.atlas(.serif, 15)).foregroundStyle(Palette.ink)
                                .lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        .frame(minHeight: Metrics.tap)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
                .padding(.bottom, 12)
            }
            HStack(spacing: 12) {
                if model.looseMaps.count >= 2 {
                    CTAButton("Fundar") { Task { await model.found() } }
                        .fixedSize()
                        .disabled(!model.canFound)
                }
                QuietButton("Cancelar") { model.closeFounding() }
            }
        }
        .padding(EdgeInsets(top: 20, leading: 22, bottom: 20, trailing: 22))
        .frame(maxWidth: .infinity, alignment: .leading)
        .plate()
    }

    private static let pins = [Palette.gilt, NodeState.frontier.color, NodeState.mastered.color, Palette.accent]

    /// `ContinentPlate` on a phone: the pin and its kicker, the name, up to
    /// three of its maps with their mastery, what else it holds, and the
    /// average beside the way in. Neighbours lean differently, so a column of
    /// them reads as a pinboard. ponytail: the web's chart of the landmass
    /// heads the scrap; it waits on the continent chart (see `ContinentView`).
    private func continentPlate(_ group: ContinentGroup, index i: Int, _ model: HomeViewModel) -> some View {
        let pin = Self.pins[i % Self.pins.count]
        let lean = Double(i % 2 == 1 ? -1 : 1) * (0.4 + Double(group.id.utf8.reduce(0) { $0 &+ Int($1) } % 5) / 10)
        return Scrap(pin: pin) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) {
                    Circle().fill(pin).frame(width: 7, height: 7).shadow(color: pin.opacity(0.6), radius: 4)
                    Kicker("Continente", tint: pin, size: 10.5)
                }
                .padding(.bottom, 6)
                Text(verbatim: group.continent.name).font(.atlas(.display, 21)).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.leading)
                    .padding(.bottom, 14)
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(group.members.prefix(HomeViewModel.plateRows)) { m in
                        HStack(spacing: 10) {
                            Text(verbatim: m.map.subject).font(.atlas(.serif, 13)).foregroundStyle(Palette.ink)
                                .lineLimit(1)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            MasteryBar(pct: m.pct).frame(width: 64)
                            Text(verbatim: "\(m.pct)%").font(.atlas(.caps, 11)).foregroundStyle(Palette.inkMuted)
                                .frame(width: 34, alignment: .trailing)
                        }
                    }
                    if let tail = model.plateTail(group) {
                        Text(verbatim: tail).font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkFaint)
                    }
                }
                .padding(.bottom, 12)
                HStack(alignment: .firstTextBaseline) {
                    Text("\(group.mean)% dominado").font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkMuted)
                    Spacer(minLength: 8)
                    Text("Abrir →").font(.atlas(.serif, 13.5, weight: .semibold)).foregroundStyle(pin)
                }
                .padding(.top, 10)
                .overlay(alignment: .top) { Rectangle().fill(Palette.hairlineStrong).frame(height: 1) }
            }
            .padding(EdgeInsets(top: 20, leading: 20, bottom: 16, trailing: 20))
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .rotationEffect(.degrees(lean), anchor: .top)
    }
}
