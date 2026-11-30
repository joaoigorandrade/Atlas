import Navigation
import SwiftUI

/// "Perfil" (`ProfileScreen`) — who is signed in, the four headline numbers,
/// what the run is for, and the rows that leave it. The stats sit 2×2.
struct ProfileView: View {
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @EnvironmentObject private var tabs: AtlasTabNavigator
    @State private var model: ProfileViewModel?

    var body: some View {
        Group {
            if let model { content(model) } else { Color.clear }
        }
        .paper()
        .task { if model == nil { model = ProfileViewModel(store: store) } }
    }

    private func content(_ model: ProfileViewModel) -> some View {
        VStack(spacing: 0) {
            TopBar { Text("Perfil").font(.atlas(.display, 21)).foregroundStyle(Palette.ink) }

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    // The web's header: the avatar, the name in Fell, the
                    // address under it, and the way into the settings.
                    VStack(alignment: .leading, spacing: 18) {
                        HStack(spacing: 18) {
                            Avatar(model.email, size: 78)
                            VStack(alignment: .leading, spacing: 5) {
                                Text(verbatim: model.name)
                                    .font(.atlas(.display, 30))
                                    .foregroundStyle(Palette.ink)
                                    .lineLimit(1)
                                Text(verbatim: model.email)
                                    .font(.atlas(.serif, 14))
                                    .foregroundStyle(Palette.inkMuted)
                                    .lineLimit(1)
                                    .truncationMode(.middle)
                            }
                        }
                        Button { navigator.navigate(to: .settings) } label: {
                            Text("Editar perfil")
                                .font(.atlas(.sans, 14))
                                .foregroundStyle(Palette.ink)
                                .padding(.horizontal, 18)
                                .frame(minHeight: Metrics.tap)
                                .boxed(Palette.card, border: Palette.hairlineStrong)
                        }
                        .pressable()
                    }
                    .setIn(0)

                    stats(model).padding(.top, 32).setIn(1)
                    profile(model).padding(.top, 32).setIn(2)
                    rows(model).padding(.top, 16).setIn(3)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 32)
                .padding(.bottom, 28)
            }
        }
    }

    // MARK: - The four headline numbers

    private func stats(_ model: ProfileViewModel) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)], spacing: 14) {
            stat("\(model.streak)", model.streak == 1 ? "Dia seguido" : "Dias seguidos", tint: Palette.amberInk)
            stat(model.masteredCount, "Conceitos dominados")
            stat(model.frontierCount, "Na fronteira")
            stat(model.masteredShare, "Do mapa dominado")
        }
        .animation(Motion.reward, value: model.masteredShare)
    }

    private func stat(_ value: String, _ label: LocalizedStringKey, tint: Color = Palette.ink) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(verbatim: value).font(.atlas(.serif, 26)).foregroundStyle(tint)
                .contentTransition(.numericText())
            Text(label).font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkFaint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .boxed(Palette.card, border: Palette.hairlineStrong)
    }

    // MARK: - What the run is for

    private func profile(_ model: ProfileViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Kicker("Perfil de aprendizado").padding(.bottom, 16)
            Text("Aprendendo atualmente para").font(.atlas(.serif, 13.5))
                .foregroundStyle(Palette.inkMuted).padding(.bottom, 6)
            Text(verbatim: model.goalLabel).font(.atlas(.serif, 20)).foregroundStyle(Palette.ink)

            let interests = model.interests
            if !interests.isEmpty {
                Text("Interesses — usados para analogias e exemplos").font(.atlas(.serif, 13.5))
                    .foregroundStyle(Palette.inkMuted).padding(.top, 22)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 90), spacing: 9, alignment: .leading)],
                          alignment: .leading, spacing: 9) {
                    ForEach(interests, id: \.self) {
                        Chip(verbatim: $0, tint: Palette.accent, background: Palette.accentBg)
                    }
                }
                .padding(.top, 11)
            }
        }
        .padding(26)
        .frame(maxWidth: .infinity, alignment: .leading)
        .boxed(Palette.card, border: Palette.hairlineStrong)
    }

    // MARK: - The way out

    private func rows(_ model: ProfileViewModel) -> some View {
        @Bindable var model = model
        return VStack(spacing: 0) {
            Button { navigator.navigate(to: .settings) } label: {
                row("Preferências e notificações", "Meta diária, lembretes, voz, andaimes de apoio")
            }
            Divider().overlay(Palette.hairline)
            Button { tabs.switchTab(to: .review) } label: {
                row("Cronograma de revisão", verbatim: model.reviewSummary)
            }
            Divider().overlay(Palette.hairline)
            Button { navigator.navigate(to: .calibration) } label: {
                row("Calibração", "Sua confiança contra o que você entrega")
            }
            Divider().overlay(Palette.hairline)
            Button { model.confirmingSignOut = true } label: {
                row("Sair", nil, tint: NodeState.gap.color)
            }
            // It sits directly under two navigation rows in the same card, and
            // the tap is not undoable.
            .confirmationDialog("Sair da sua conta?", isPresented: $model.confirmingSignOut, titleVisibility: .visible) {
                Button("Sair", role: .destructive) { Task { await model.signOut() } }
                Button("Cancelar", role: .cancel) {}
            }
        }
        .buttonStyle(Pressable())
        .boxed(Palette.card, border: Palette.hairlineStrong)
    }

    private func row(_ title: LocalizedStringKey, _ note: LocalizedStringKey? = nil, verbatim: String? = nil,
                     tint: Color = Palette.ink) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.atlas(.serif, 15)).foregroundStyle(tint)
                if let note { Text(note).font(.atlas(.serif, 13)).foregroundStyle(Palette.inkFaint) }
                if let verbatim { Text(verbatim: verbatim).font(.atlas(.serif, 13)).foregroundStyle(Palette.inkFaint) }
            }
            Spacer(minLength: 0)
            Text(verbatim: "→").foregroundStyle(tint == Palette.ink ? Palette.inkGhost : tint)
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 18)
        .frame(minHeight: 64)
        .contentShape(.rect)
    }
}
