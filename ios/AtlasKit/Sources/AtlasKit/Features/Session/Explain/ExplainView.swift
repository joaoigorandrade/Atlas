import Navigation
import SwiftUI

/// "Explain" — how would you explain this to someone who has never heard of
/// it? A model explanation, one card at a time, then a listener's
/// misconception and the reply that actually clears it up.
struct ExplainView: View {
    let session: SessionViewModel
    @EnvironmentObject private var navigator: AtlasNavigator
    @State private var model: ExplainViewModel?

    var body: some View {
        Group {
            if let model { content(model).transition(.arrival) } else { Waiting("Montando como explicar isso…") }
        }
        .paper()
        .dismissesKeyboardOnTap()
        .animation(Motion.enter, value: model == nil)
        .task {
            let model = model ?? ExplainViewModel(session: session)
            self.model = model
            await model.load()
        }
    }

    @ViewBuilder
    private func content(_ model: ExplainViewModel) -> some View {
        VStack(spacing: 0) {
            // The phone masthead keeps its buttons and drops the card count.
            PhaseBar(.explain, title: model.node.label, back: { navigator.pop() })
            if let content = model.content {
                sheet(content, model)
            } else {
                Waiting(verbatim: model.waitingCopy, spinning: model.message.isEmpty)
                if model.failed {
                    Dock {
                        CTAButton("Tentar de novo", tint: Palette.explainInk) {
                            Task { await model.load() }
                        }
                    }
                }
            }
        }
    }

    private func sheet(_ content: ExplainContent, _ model: ExplainViewModel) -> some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Kicker("Como você explicaria isso para alguém que nunca ouviu falar?", size: 10.5)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.bottom, 4)
                    ForEach(model.cards, id: \.self) { card($0, content).transition(.opacity) }
                    if model.checking { check(content, model).transition(.opacity) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 18)
                .padding(.bottom, 24)
            }
            if !model.checking {
                Dock { CTAButton("Próximo cartão →", tint: Palette.explainInk) { model.reveal() } }
            } else if model.session.done {
                // The plan still decides what opens (`advance`); the button
                // only says go on, as the web's does.
                Dock { CTAButton("Continuar →") { model.advance() } }
            }
        }
        .sensoryFeedback(.success, trigger: model.session.done)
    }

    // MARK: - The model, card by card

    private func card(_ card: ExplainCard, _ content: ExplainContent) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            switch card {
            case .problem:
                Kicker("Comece pelo problema", tint: Palette.explainInk)
                prose(content.problem)
            case .analogy:
                Kicker("A analogia", tint: Palette.explainInk)
                prose(content.analogy.text)
                aside("Onde ela falha", content.analogy.breaks)
            case .order:
                Kicker("A ordem", tint: Palette.explainInk)
                ForEach(Array(content.order.enumerated()), id: \.offset) { i, idea in
                    prose("\(i + 1). \(idea)")
                }
            case .misconception:
                Kicker("O que seu ouvinte vai entender errado", tint: Palette.explainInk)
                prose(content.misconception.belief)
                aside("Por que é tentador", content.misconception.tempting)
            case .checkBack:
                Kicker("Confira se ele entendeu", tint: Palette.explainInk)
                prose(content.checkBack.question)
                aside("Uma resposta certa contém", content.checkBack.rightAnswer)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .boxed(Palette.card, border: Palette.hairlineStrong, radius: Metrics.panelRadius)
    }

    private func prose(_ text: String) -> some View {
        Text(Markdown.rich(text))
            .font(.atlas(.serif, 16.5))
            .lineSpacing(4)
            .foregroundStyle(Palette.ink)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func aside(_ head: LocalizedStringKey, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Kicker(head, tint: Palette.inkFaint)
            Text(Markdown.rich(text))
                .font(.atlas(.serif, 15))
                .foregroundStyle(Palette.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 4)
    }

    // MARK: - The check

    private func check(_ content: ExplainContent, _ model: ExplainViewModel) -> some View {
        @Bindable var model = model
        return VStack(alignment: .leading, spacing: 10) {
            Kicker("Seu ouvinte diz", tint: Palette.inkFaint)
                .padding(.top, 12)
            Text(Markdown.rich(content.listener.says))
                .font(.atlas(.serif, 16.5))
                .italic()
                .foregroundStyle(Palette.ink)
                .fixedSize(horizontal: false, vertical: true)
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .boxed(Palette.explainBg, border: Palette.explainBorder, radius: Metrics.panelRadius)

            if model.picked == nil, let read = model.read {
                Text("\(read) Tente outra resposta.")
                    .font(.atlas(.serif, 15))
                    .foregroundStyle(Palette.amberInk)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let picked = model.picked {
                VStack(alignment: .leading, spacing: 6) {
                    Kicker(picked.correct ? "Isso desfaz o erro" : "Isso deixa o erro de pé",
                           tint: picked.correct ? Palette.explainInk : Palette.amberInk)
                    Text(verbatim: picked.label)
                        .font(.atlas(.serif, 15.5))
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(Markdown.rich(picked.why))
                        .font(.atlas(.serif, 15))
                        .foregroundStyle(Palette.inkMuted)
                        .fixedSize(horizontal: false, vertical: true)
                    if let read = model.read {
                        Text(verbatim: read)
                            .font(.atlas(.serif, 14))
                            .italic()
                            .foregroundStyle(Palette.inkMuted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if !picked.correct {
                        Text("Tente outra resposta.")
                            .font(.atlas(.serif, 15))
                            .foregroundStyle(Palette.amberInk)
                    }
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .boxed(Palette.card, border: picked.correct ? Palette.explainInk : Palette.amberInk.opacity(0.45),
                       radius: Metrics.panelRadius)
            }

            if !model.session.done {
                Text("O que você responde?")
                    .font(.atlas(.serif, 16).weight(.semibold))
                    .foregroundStyle(Palette.ink)
                    .padding(.top, 4)
                // The toggle always shows; the judge needs two replies to map
                // onto, so with one left the option stands in for the box.
                if model.open.count > 1 {
                    PhaseAnswerBox(text: $model.draft, ownWords: $model.ownWords,
                                   placeholder: String(localized: "O que você responderia?…"),
                                   submitLabel: "Responder →", judging: model.judging,
                                   error: model.judgeError, dictation: model.dictation,
                                   tint: Palette.explainInk) { model.say() }
                } else {
                    PhaseAnswerToggle(ownWords: $model.ownWords, tint: Palette.explainInk)
                }
                if !model.asksOwnWords {
                    ForEach(model.open, id: \.index) { option in
                        ChoiceRow(Markdown.plain(option.reply.label)) { model.pick(option.index) }
                    }
                }
            }
        }
    }
}
