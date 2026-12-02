import Navigation
import SwiftUI

/// "Configurações" (`SettingsScreen`) — language, country, voice, the daily
/// target, interests and the reminder, then the learner's data and account.
/// Pushed from the profile; the tab bar stays behind it.
struct SettingsView: View {
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @State private var model: SettingsViewModel?

    var body: some View {
        Group {
            if let model { content(model) } else { Color.clear }
        }
        .paper()
        .navigationBarBackButtonHidden()
        .toolbar(.hidden, for: .navigationBar)
        .task { if model == nil { model = SettingsViewModel(store: store) } }
    }

    private func content(_ model: SettingsViewModel) -> some View {
        @Bindable var store = store
        return VStack(spacing: 0) {
            TopBar {
                HStack(spacing: 10) {
                    BackButton { navigator.pop() }
                    Kicker("Configurações", size: 10.5)
                }
                .padding(.leading, -12)
            }

            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    Text("Ajuste a jornada").font(.atlas(.display, 34)).foregroundStyle(Palette.ink)
                        .padding(.bottom, 6)

                    field("Idioma", "interface e conteúdo gerado por IA") {
                        HStack(spacing: 10) {
                            ForEach(AtlasAPI.languages, id: \.self) { code in
                                choice(code == "pt-BR" ? "Português" : "English", on: store.language == code) {
                                    model.choose(language: code)
                                }
                            }
                        }
                    }

                    field("País", "temas de finanças, direito e impostos usam as regras dele") {
                        Menu {
                            ForEach(Self.countries, id: \.self) { code in
                                Button(Locale.current.localizedString(forRegionCode: code) ?? code) {
                                    store.setCountry(code)
                                }
                            }
                        } label: {
                            Chip(verbatim: Locale.current.localizedString(forRegionCode: store.country ?? "") ?? "—",
                                 dot: Palette.accent)
                        }
                    }

                    field("Voz", "fale em vez de digitar, ouça em vez de ler") {
                        VStack(spacing: 0) {
                            toggle(store.dictationOn ? "Ditado ligado — microfone em toda caixa de resposta"
                                                     : "Ditado desligado — só digitação", $store.dictationOn)
                            Divider().overlay(Palette.hairline)
                            toggle(store.readAloudOn ? "Leitura em voz alta ligada — as seções do Consume podem ser ouvidas"
                                                     : "Leitura em voz alta desligada — a leitura fica em silêncio", $store.readAloudOn)
                        }
                        .boxed(Palette.card, border: Palette.hairlineStrong)
                    }

                    field("Meta diária", "unidade de sequência e orçamento honesto de fila") {
                        HStack(spacing: 10) {
                            ForEach(dailyTargets, id: \.self) { minutes in
                                choice("\(minutes) min", on: store.dailyTarget == minutes) { model.choose(dailyTarget: minutes) }
                            }
                        }
                    }

                    // What the Consume prompt draws its analogies from — and
                    // part of that generation's cache key.
                    field("Interesses", "de onde vêm as analogias e exemplos") {
                        TextField("ex.: xadrez, investimentos, culinária", text: $store.interests)
                            .font(.atlas(.serif, 15))
                            .foregroundStyle(Palette.ink)
                            .padding(.horizontal, 16)
                            .frame(minHeight: 48)
                            .boxed(Palette.card, border: Palette.hairlineStrong)
                    }

                    field("Lembrete") {
                        VStack(alignment: .leading, spacing: 0) {
                            Toggle(isOn: Binding(get: { model.reminderOn }, set: { model.toggleReminder($0) })) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Lembrete de revisão").font(.atlas(.serif, 15)).foregroundStyle(Palette.ink)
                                    Text("uma notificação por dia").font(.atlas(.serif, 13.5)).foregroundStyle(Palette.inkFaint)
                                }
                            }
                            .tint(Palette.accent)
                            .padding(.horizontal, 15)
                            .frame(minHeight: 60)
                            if model.reminderOn {
                                Divider().overlay(Palette.hairline)
                                DatePicker("Horário", selection: Bindable(model).reminderTime,
                                           displayedComponents: .hourAndMinute)
                                    .font(.atlas(.serif, 15))
                                    .foregroundStyle(Palette.ink)
                                    .tint(Palette.accent)
                                    .padding(.horizontal, 15)
                                    .frame(minHeight: 56)
                            }
                        }
                        .boxed(Palette.card, border: Palette.hairlineStrong)
                        if model.reminderDenied {
                            Text("As notificações do Atlas estão desligadas nos Ajustes do iPhone.")
                                .font(.atlas(.serif, 14.5))
                                .foregroundStyle(Palette.amberInk)
                            Button("Abrir os Ajustes") { openSettings() }
                                .font(.atlas(.serif, 15))
                                .foregroundStyle(Palette.accent)
                                .frame(minHeight: Metrics.tap)
                        }
                    }
                    .animation(Motion.standard, value: model.reminderOn)

                    data(model)
                }
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 24)
                .padding(.bottom, 30)
            }
        }
        // Said in the old language, since the interface has not switched yet.
        .alert("Idioma alterado", isPresented: model.isLanguageChanged) {
            Button("Abrir os Ajustes") { openSettings() }
            Button("OK", role: .cancel) {}
        } message: {
            Text("O conteúdo novo já sai nesse idioma. A interface muda na próxima vez que o Atlas abrir — ou agora, pelo idioma do app nos Ajustes do iPhone.")
        }
        .alert("Apagar minha conta?", isPresented: model.isConfirmingDelete) {
            Button("Cancelar", role: .cancel) { model.cancelDelete() }
            Button("Apagar tudo", role: .destructive) { Task { await model.delete() } }
        } message: {
            Text("Seu mapa, seu progresso e seus cartões são apagados do servidor. Não dá para desfazer.")
        }
    }

    /// The app's own page in the iPhone's settings — its language and its
    /// notifications both live there.
    private func openSettings() {
        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
    }

    // MARK: - Your data

    private func data(_ model: SettingsViewModel) -> some View {
        VStack(alignment: .leading, spacing: 30) {
            field("Seus dados", "são seus — leve para onde quiser") {
                ShareLink(item: model.exportedMap) { exportLabel("Exportar mapa · nós, conexões e domínio (JSON)") }
                ShareLink(item: model.exportedCardsJSON) {
                    exportLabel("Exportar cartões · baralho completo com cronograma (JSON)")
                }
                ShareLink(item: model.exportedCards) { exportLabel("Exportar cartões · importável no Anki (CSV)") }
            }
            field("Conta", "excluir tudo — sem volta") {
                Button { model.askToDelete() } label: {
                    exportLabel("Excluir conta e todos os dados", tint: NodeState.gap.color)
                }
                .pressable()
                if !model.message.isEmpty {
                    Text(verbatim: model.message).font(.atlas(.serif, 14.5)).foregroundStyle(Palette.dangerInk)
                        .transition(.opacity.combined(with: .move(edge: .top)))
                }
                Link("Privacidade e dados", destination: model.privacyURL)
                    .font(.atlas(.serif, 12.5))
                    .foregroundStyle(Palette.inkMuted)
                    .underline()
                    .frame(minHeight: Metrics.tap)
            }
        }
        .animation(Motion.standard, value: model.message)
    }

    // MARK: - The pieces the design repeats

    /// The countries offered — where the app's learners are.
    static let countries = ["BR", "PT", "US", "GB", "CA", "AU", "IE", "ES", "MX", "AR", "CO", "CL",
                            "FR", "DE", "IT", "NL", "AO", "MZ", "IN", "JP"]

    /// `Section`: the label, a dash, the hint in a fainter ink, then the control.
    private func field<Content: View>(_ title: LocalizedStringKey, _ note: LocalizedStringKey? = nil,
                                      @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let note {
                Text("\(Text(title).foregroundStyle(Palette.inkSoft)) \(Text("— \(Text(note))").foregroundStyle(Palette.inkGhost))")
                    .font(.atlas(.serif, 14))
            } else {
                Text(title).font(.atlas(.serif, 14)).foregroundStyle(Palette.inkSoft)
            }
            content()
        }
    }

    private func choice(_ title: LocalizedStringKey, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.atlas(.sans, 14, weight: on ? .semibold : .regular))
                .foregroundStyle(on ? Palette.accent : Palette.inkSoft)
                .frame(maxWidth: .infinity, minHeight: 48)
                .boxed(on ? Palette.accentBg : Palette.card, border: on ? Palette.accent : Palette.hairlineStrong)
        }
        .pressable()
        .animation(Motion.snap, value: on)
    }

    /// An on/off row whose sentence says which state it is in, as the web's.
    private func toggle(_ title: LocalizedStringKey, _ value: Binding<Bool>) -> some View {
        Toggle(isOn: value) {
            Text(title).font(.atlas(.serif, 14)).foregroundStyle(value.wrappedValue ? Palette.accent : Palette.inkSoft)
        }
        .tint(Palette.accent)
        .padding(.horizontal, 15)
        .frame(minHeight: 56)
    }

    private func exportLabel(_ title: LocalizedStringKey, tint: Color = Palette.ink) -> some View {
        Text(title)
            .font(.atlas(.serif, 13.5))
            .foregroundStyle(tint)
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 15)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .boxed(Palette.card, border: tint == Palette.ink ? Palette.hairlineStrong : tint)
    }
}
