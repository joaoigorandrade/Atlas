import SwiftUI
import UniformTypeIdentifiers

/// Screen 5 — Boas-vindas. The topic box (and an optional source) and
/// "Começar". There is one flow, so nothing to pick (docs/PLAN-FLOW.md §1).
struct WelcomeView: View {
    @Bindable var onboarding: OnboardingViewModel
    @FocusState private var editing: Bool
    @State private var pickingSource = false

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    // Centred, as the web's leaf sets its head.
                    VStack(spacing: 0) {
                        RoseMark(size: 46)
                        Kicker("Atlas · aprenda qualquer coisa", size: 11)
                            .padding(.top, 14)
                            .padding(.bottom, 12)
                        Text("O que você quer aprender?")
                            .font(.atlas(.display, 34))
                            .foregroundStyle(Palette.ink)
                    }
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 28)
                    .setIn(0)

                    topicField
                    if !onboarding.scopes.isEmpty {
                        scopeOffers.padding(.top, 20)
                            .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                    if !onboarding.message.isEmpty {
                        notice.padding(.top, 16)
                            .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 20)
                .padding(.top, 36)
                .padding(.bottom, 32)
                .leaf()
                .padding(.horizontal, 16)
                .padding(.top, onboarding.canLeave ? 72 : 56)
                .padding(.bottom, 40)
                // A learner who already has maps came here from "Novo mapa" —
                // this is the way back to them, on the endpaper above the leaf.
                .overlay(alignment: .topLeading) {
                    if onboarding.canLeave {
                        Button { onboarding.leave() } label: {
                            Text("← Seu atlas")
                                .font(.atlas(.display, 15.5)).italic()
                                .foregroundStyle(Palette.inkMuted)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 36)
                                .boxed(Palette.card, border: Palette.hairlineStrong)
                        }
                        .pressable()
                        .padding(16)
                    }
                }
            }
            .background { Endpaper() }
            .scrollDismissesKeyboard(.interactively)
            .dismissesKeyboardOnTap()

            Dock {
                CTAButton("Começar →", hero: true) { build() }
                    // The web keeps it disabled until there is a topic.
                    .disabled(onboarding.form.topic.trimmed.isEmpty)
                Text("De um a quatro conceitos · leia, explique, faça, guarde — e uma prova no fim")
                .font(.atlas(.serif, 14))
                .foregroundStyle(Palette.inkGhost)
                .multilineTextAlignment(.center)
            }
        }
        .paper()
        // Both of these are answers to the topic field — a scope fork or an
        // honest failure — and both appear directly under it.
        .animation(Motion.standard, value: onboarding.scopes.count)
        .animation(Motion.standard, value: onboarding.message)
    }

    // MARK: - Pieces

    /// The one field for *what* (`TopicComposer`): the topic, and a source to
    /// ground it in either mode. Return builds; while empty, a few starts.
    private var topicField: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(spacing: 0) {
                TextField("Um tema, uma pergunta, algo de que você sempre ouve falar…",
                          text: $onboarding.form.topic, axis: .vertical)
                    .font(.atlas(.serif, 20))
                    .foregroundStyle(Palette.ink)
                    .lineLimit(3...)
                    .focused($editing)
                    .submitLabel(.go)
                    .onSubmit { if !onboarding.form.topic.trimmed.isEmpty { build() } }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 16)
                    // A vertical field takes Return as a newline; the web's
                    // Enter builds, so a typed trailing newline does here.
                    .onChange(of: onboarding.form.topic) { old, new in
                        guard new.hasSuffix("\n"), new.dropLast() == old else { return }
                        onboarding.form.topic = old
                        if !old.trimmed.isEmpty { build() }
                    }
                Rectangle().fill(Palette.hairline).frame(height: 1)
                sourceRow
            }
            .background(Palette.card, in: .rect(cornerRadius: 3))
            .overlay {
                RoundedRectangle(cornerRadius: 3).strokeBorder(Palette.hairlineStrong, lineWidth: 1)
            }
            .shadow(color: Palette.shade(0.05), radius: 9, y: 4)

            if onboarding.form.topic.trimmed.isEmpty { starters }
        }
        .fileImporter(isPresented: $pickingSource,
                      allowedContentTypes: [.pdf, .plainText, UTType(filenameExtension: "md") ?? .plainText]) { result in
            if case .success(let url) = result { onboarding.attach(url) }
        }
    }

    private var sourceRow: some View {
        HStack(spacing: 10) {
            if let note = onboarding.sourceNote {
                Text(verbatim: note)
                    .font(.atlas(.serif, 13.5))
                    .foregroundStyle(Palette.accent)
                    .padding(.horizontal, 9).padding(.vertical, 3)
                    .background(Palette.accentBg, in: .rect(cornerRadius: 3))
                if onboarding.readingSource {
                    ProgressView().controlSize(.small).tint(Palette.accent)
                } else {
                    Button("trocar") { pickingSource = true }
                        .font(.atlas(.sans, 12.5))
                        .underline()
                        .foregroundStyle(Palette.inkSoft)
                        .frame(minHeight: Metrics.tap)
                }
            } else {
                Button { pickingSource = true } label: {
                    Text("+ Adicionar fonte")
                        .font(.atlas(.sans, 12.5))
                        .foregroundStyle(Palette.inkSoft)
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .overlay {
                            RoundedRectangle(cornerRadius: 3).strokeBorder(Palette.hairlineStrong, lineWidth: 1)
                        }
                        .frame(minHeight: Metrics.tap)
                }
                .pressable()
                Text("PDF ou ementa")
                    .font(.atlas(.serif, 13))
                    .foregroundStyle(Palette.inkFaint)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14)
        .frame(minHeight: Metrics.tap + 8)
    }

    /// Starting points while the field is empty — the web's "Experimente".
    private var starters: some View {
        VStack(alignment: .leading, spacing: 8) {
            Kicker("Experimente", size: 11)
            VStack(alignment: .leading, spacing: 8) {
                ForEach(starterTopics, id: \.key) { example in
                    Button { onboarding.form.topic = String(localized: example) } label: {
                        Text(example)
                            .font(.atlas(.serif, 14))
                            .foregroundStyle(Palette.inkSoft)
                            .padding(.horizontal, 12).padding(.vertical, 5)
                            .background(Palette.chipBg, in: .capsule)
                    }
                    .pressable()
                }
            }
        }
    }

    private let starterTopics: [LocalizedStringResource] = [
        "Como as vacinas treinam o sistema imune",
        "Pensamento bayesiano",
        "A queda da República Romana",
        "Teoria musical para violonistas",
    ]

    private func build() {
        editing = false
        onboarding.buildMap()
    }

    /// The topic was too broad for one map: pick a part — it seeds a continent
    /// the other parts wait on — or "Só ir" for its essential four (#30).
    private var scopeOffers: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("“\(onboarding.form.topic)” é grande — escolha uma parte para começar:")
                .font(.atlas(.serif, 14.5))
                .foregroundStyle(Palette.amberInk)
                .padding(.bottom, 6)
            ForEach(onboarding.scopes, id: \.label) { scope in
                Button { onboarding.pick(scope) } label: {
                    offer(Text(verbatim: "\(scope.label) →"), note: Text(verbatim: scope.note), ink: Palette.ink)
                        .boxed(Palette.card, border: Palette.hairlineStrong)
                }
                .pressable()
            }
            Button { onboarding.justGo() } label: {
                offer(Text("Só ir →"), note: Text("Um mapa com os quatro essenciais, agora mesmo."), ink: Palette.amberInk)
                    .overlay {
                        RoundedRectangle(cornerRadius: Metrics.fieldRadius)
                            .strokeBorder(Palette.amberInk, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                    }
            }
            .pressable()
            .disabled(onboarding.charting)
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 18)
        .boxed(Palette.amberBg, border: Palette.amberInk.opacity(0.25))
    }

    /// One offer (`Offer` in ScopeOffers.tsx): its name, and a line on it.
    private func offer(_ label: Text, note: Text, ink: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            label.font(.atlas(.serif, 16.5)).foregroundStyle(ink)
            note.font(.atlas(.serif, 13)).foregroundStyle(Palette.inkSoft)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 15)
        .padding(.vertical, 12)
    }

    private var notice: some View {
        Text(verbatim: onboarding.message)
            .font(.atlas(.serif, 15))
            .foregroundStyle(Palette.amberInk)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.amberBg, in: .rect(cornerRadius: 3))
            .overlay {
                RoundedRectangle(cornerRadius: 3).strokeBorder(Palette.amberInk.opacity(0.2), lineWidth: 1)
            }
    }
}
