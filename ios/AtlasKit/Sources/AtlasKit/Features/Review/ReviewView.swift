import Navigation
import SwiftUI

/// "Revisão" — the deck, one card at a time: answer it, turn it, grade it
/// (`RetainView.tsx` at phone width). A miss re-explains right there and links
/// back to the reading; it never changes the map.
public struct ReviewView: View {
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @EnvironmentObject private var tabs: AtlasTabNavigator
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var model: ReviewViewModel?

    public init() {}

    public var body: some View {
        Group {
            if let model { content(model) } else { Color.clear }
        }
        .paper()
        // Keyed on the tab, because the tab is the one thing that changes when
        // the learner comes back and never while the deck is being built. Keyed
        // on `store.cards.count`, drafting cancelled its own task mid-draft.
        // `open()` leaves a deck in progress alone, so re-entering never
        // restarts a pass.
        .task(id: tabs.selectedTab) {
            guard tabs.selectedTab == .review else { return }
            let model = model.flatMap { $0.topicId == store.topicId ? $0 : nil } ?? ReviewViewModel(store: store)
            self.model = model
            await model.open()
        }
    }

    @ViewBuilder
    private func content(_ model: ReviewViewModel) -> some View {
        VStack(spacing: 0) {
            TopBar {
                VStack(alignment: .leading, spacing: 2) {
                    Kicker("Retain · Revisão", tint: Palette.accent, size: 9.5)
                    Text(verbatim: store.subject.isEmpty ? "Atlas" : store.subject)
                        .font(.atlas(.serif, 17)).foregroundStyle(Palette.ink).lineLimit(1)
                }
            } trailing: {
                Chip(verbatim: model.queueLabel, dot: Palette.accent, tint: Palette.accent, background: Palette.accentBg)
            }

            if let card = model.card, model.hasCard {
                deck(model, card)
                dock(model)
            } else if model.drafting {
                Waiting(verbatim: model.waitingCopy)
            } else {
                resting(model)
            }
        }
        // The deck moving on is the screen's one motion: the answered card
        // leaves left, the next one arrives from the right.
        .animation(Motion.standard, value: model.index)
        .animation(Motion.standard, value: model.hasCard)
        .sensoryFeedback(.selection, trigger: model.stage)
    }

    // MARK: - Nothing on the deck

    /// A finished pass (`RetainFinished`), a queue with nothing due, or a
    /// failure — never a blank screen.
    private func resting(_ model: ReviewViewModel) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if model.finished, model.gradedCount > 0 {
                    finished
                    // The last answer of the pass can be taken back too.
                    if model.canUndo { tools(model).padding(.top, 8) }
                } else {
                    Kicker("Revisão", size: 10)
                    Text(verbatim: model.waitingCopy)
                        .font(.atlas(.display, 24))
                        .foregroundStyle(Palette.ink)
                        .lineSpacing(4)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 8)
                    if let next = model.nextDueCopy {
                        Text(verbatim: next)
                            .font(.atlas(.serif, 15)).foregroundStyle(Palette.inkMuted)
                            .padding(.top, 10)
                    }
                    if model.canRetry {
                        CTAButton("Tentar de novo", tint: Palette.accent) {
                            Task { await model.retry() }
                        }
                        .padding(.top, 20)
                    }
                }
                if !model.forecast.isEmpty { health(model).padding(.top, 24) }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 28)
            .padding(.bottom, 32)
        }
    }

    /// The done-for-today surface: short, winnable, the streak ticking forward.
    private var finished: some View {
        VStack(spacing: 0) {
            Kicker("Terminado por hoje", tint: Palette.accent, size: 11)
            Text("Fila zerada. Você terminou num nó verde.")
                .font(.atlas(.display, 26)).foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center).padding(.top, 14)
            Text("Curto, vencível, e acendeu alguma coisa — a sensação que te traz de volta amanhã. O FSRS já agendou cada cartão para seu próximo momento ideal.")
                .font(.atlas(.serif, 14.5)).foregroundStyle(Palette.inkMuted)
                .multilineTextAlignment(.center).lineSpacing(3).padding(.top, 12)
            HStack(spacing: 10) {
                figure("\(store.streak)", store.streak == 1 ? "dia seguido" : "dias seguidos", Palette.amberInk)
                figure("+1", "hoje, dominados", Palette.accent)
                figure("\(store.masteredCount)", "nós vivos", Palette.ink)
            }
            .padding(.top, 24)
            CTAButton("Voltar ao mapa →", tint: Palette.accent) { tabs.switchTab(to: .map) }
                .padding(.top, 22)
        }
        .padding(.vertical, 28)
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity)
        .boxed(Palette.card, border: NodeState.mastered.color.opacity(0.3))
    }

    private func figure(_ value: String, _ label: LocalizedStringKey, _ tint: Color) -> some View {
        VStack(spacing: 3) {
            Text(verbatim: value).font(.atlas(.display, 26)).foregroundStyle(tint)
            Kicker(label, size: 9.5).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 14)
        .background(Palette.cardAlt)
        .plate()
    }

    /// Today's budget — minutes, never a wall of cards (`RetainSidebar`).
    private func budget(_ model: ReviewViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Kicker("Orçamento de hoje", size: 9.5)
            Text("Revisão de hoje · \(store.reviewBudgetMin) min")
                .font(.atlas(.serif, 13)).foregroundStyle(Palette.inkMuted).padding(.top, 6)
            ProgressBar(value: model.progress).padding(.top, 11)
            Text("Sua meta diária, em minutos. A fila traz todos os cartões vencidos — pare quando quiser; o que ficar continua vencido para a próxima vez.")
                .font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkFaint).lineSpacing(2).padding(.top, 11)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.card)
        .plate()
    }

    /// The FSRS forecast: due now · this week · rock-solid.
    private func health(_ model: ReviewViewModel) -> some View {
        VStack(alignment: .leading, spacing: 13) {
            Kicker("Saúde da retenção · previsão FSRS", size: 9.5)
            ForEach(model.forecast) { row in
                HStack(spacing: 12) {
                    RoundedRectangle(cornerRadius: 4).fill(row.tint).frame(width: 8)
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(verbatim: row.label).font(.atlas(.serif, 15)).foregroundStyle(Palette.ink)
                            Spacer()
                            Text(verbatim: row.count).font(.atlas(.serif, 16)).foregroundStyle(Palette.ink)
                        }
                        Text(verbatim: row.sub)
                            .font(.atlas(.serif, 13.5)).foregroundStyle(Palette.inkFaint).lineSpacing(2)
                    }
                }
                .frame(minHeight: 34)
            }
            Text("O FSRS prevê a lembrança de cada cartão e o mostra no seu espaçamento ideal — não em passos fixos do SM-2.")
                .font(.atlas(.serif, 12.5)).italic().foregroundStyle(Palette.inkFaint).lineSpacing(2)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.cardAlt)
        .plate()
    }

    // MARK: - The deck

    private func deck(_ model: ReviewViewModel, _ card: ReviewCard) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                SegmentBar(model.rail)
                HStack {
                    Kicker("Cartão \(model.index + 1) de \(model.deck.count)", size: 9.5)
                    Spacer()
                    counts(model)
                }
                .padding(.top, 7)

                Chip(card.type.label, tint: card.type.tint, background: card.type.tint.opacity(0.08))
                    .padding(.top, 18)

                face(model, card).padding(.top, 12)
                    // Keyed by slot, not card: a missed card dealt again
                    // straight after itself still arrives as a new card.
                    .id(model.index)
                    .transition(.asymmetric(
                        insertion: .move(edge: .trailing).combined(with: .opacity),
                        removal: .move(edge: .leading).combined(with: .opacity)
                    ))

                if model.stage == .failed { failed(card).padding(.top, 22) }

                tools(model).padding(.top, 8)

                budget(model).padding(.top, 20)
                if !model.forecast.isEmpty { health(model).padding(.top, 14) }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 16)
            .padding(.bottom, 24)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    /// The two ways out of a card that are not a grade (`CardTools`): take back
    /// the last answer, and pull a wrong or useless card out of rotation. Quiet,
    /// under the card — never competing with the grades.
    private func tools(_ model: ReviewViewModel) -> some View {
        HStack {
            Button { model.takeBack() } label: { Text(verbatim: "↶ ") + Text("Desfazer") }
                .disabled(!model.canUndo)
                .accessibilityHint("Voltar atrás na última resposta")
            Spacer()
            if model.hasCard {
                Button("Suspender cartão") { model.suspend() }
                    .accessibilityHint("Errado ou inútil? Tire-o da rotação")
            }
        }
        .font(.atlas(.serif, 14)).foregroundStyle(Palette.inkMuted)
        .frame(minHeight: Metrics.tap)
    }

    /// Anki's counts — new · learning · to review, the card on screen's queue
    /// underlined.
    private func counts(_ model: ReviewViewModel) -> some View {
        let tints = [NodeState.learning.color, NodeState.gap.color, NodeState.mastered.color]
        let names: [LocalizedStringKey] = ["Novos", "Aprendendo", "A revisar"]
        return HStack(spacing: 12) {
            ForEach(0..<3, id: \.self) { q in
                Text(verbatim: "\(model.counts[q])")
                    .font(.atlas(.caps, 14, weight: .semibold)).foregroundStyle(tints[q])
                    .accessibilityLabel(Text(names[q]))
                    .accessibilityValue(Text(verbatim: "\(model.counts[q])"))
            }
        }
    }

    /// The card itself, on the two backs the design stacks behind it.
    private func face(_ model: ReviewViewModel, _ card: ReviewCard) -> some View {
        ZStack(alignment: .top) {
            ForEach(Array([(18.0, 0.956, 0.5), (9.0, 0.978, 0.75)].enumerated()), id: \.offset) { _, back in
                RoundedRectangle(cornerRadius: 3)
                    .fill(Palette.cardAlt)
                    .overlay { RoundedRectangle(cornerRadius: 3).strokeBorder(Palette.hairline, lineWidth: 1) }
                    .opacity(model.deck.count > model.index + 1 ? back.2 : 0)
                    .scaleEffect(back.1)
                    .offset(y: back.0)
            }
            VStack(spacing: 0) {
                question(model, card)
                    .font(.atlas(.display, 21))
                    .foregroundStyle(Palette.ink)
                    .lineSpacing(6)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)

                if model.stage != .question, let back = model.back(card) {
                    Divider().overlay(Palette.hairlineStrong).padding(.vertical, 18)
                    Text(Markdown.rich(back))
                        .font(.atlas(.serif, card.cloze == nil ? 19 : 16))
                        .foregroundStyle(card.cloze == nil ? Palette.ink : Palette.inkSoft)
                        .lineSpacing(5)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                        .transition(.opacity.combined(with: .move(edge: .top)))
                }
                switch model.stage {
                case .question: turnOver(model, card).padding(.top, 22)
                case .reveal:
                    aside(model, card).padding(.top, 18)
                    if !model.said.trimmed.isEmpty { suggestion(model).padding(.top, 14) }
                case .failed: EmptyView()
                }
            }
            // The web's compact `RetainCard`: 18 all round, on a plate.
            .padding(18)
            .frame(maxWidth: .infinity, minHeight: 150, alignment: .top)
            .background(Palette.card)
            .plate()
            .shadow(color: Palette.shade(0.07), radius: 15, y: 10)
        }
        .animation(Motion.standard, value: model.stage)
        .animation(Motion.standard, value: model.aside)
    }

    /// Answer first, then turn it — and the three ways to turn it are the three
    /// answers to "how sure are you?" (`CardAnswer`, `TurnOver`).
    @ViewBuilder
    private func turnOver(_ model: ReviewViewModel, _ card: ReviewCard) -> some View {
        VStack(spacing: 9) {
            if card.type != .why {
                AnswerEditor(text: Bindable(model).said,
                             placeholder: String(localized: "Responda aqui primeiro — ou de cabeça, e só vire"),
                             dictation: model.dictation, minHeight: 56, tint: NodeState.learning.color)
                    .padding(.bottom, 3)
            }
            Kicker("Mostrar resposta · qual a sua certeza?", size: 10)
            let row = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
            row {
                ForEach(Self.sure.indices, id: \.self) { sure in
                    Button { model.flip(sure: sure) } label: {
                        (Text(verbatim: "↻ ") + Text(Self.sure[sure]))
                            .font(.atlas(.caps, 12.5)).foregroundStyle(Palette.accent)
                            .lineLimit(1).minimumScaleFactor(0.8)
                            .frame(maxWidth: .infinity, minHeight: Metrics.tap)
                            .boxed(Color.clear, border: Palette.accent.opacity(0.28))
                    }
                    .pressable()
                    .accessibilityHint("mostrar a resposta")
                }
            }
        }
    }

    /// `TurnOver`'s three taps, in `CONFIDENCE_FELT` order.
    private static let sure: [LocalizedStringKey] = ["Não sei", "Quase certo", "Certeza"]

    /// "Explicar · aparte rápido" — a short explanation of this card on any
    /// turned card (`CardAside`): the idea it turns on, then how to reason
    /// from the question to the answer.
    private func aside(_ model: ReviewViewModel, _ card: ReviewCard) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Button("Explicar · aparte rápido") { model.toggleAside() }
                .font(.atlas(.serif, 14)).italic().foregroundStyle(Palette.connectInk)
                .frame(minHeight: Metrics.tap)
            if model.aside {
                asideBody(model, card)
                    .font(.atlas(.serif, 14.5)).foregroundStyle(Palette.inkSoft).lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, 15)
                    .overlay(alignment: .leading) { Rectangle().fill(Palette.connectInk).frame(width: 3) }
                    .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func asideBody(_ model: ReviewViewModel, _ card: ReviewCard) -> some View {
        if let explained = model.explanation {
            VStack(alignment: .leading, spacing: 4) {
                Text(Markdown.rich(explained.gist)).foregroundStyle(Palette.ink).padding(.bottom, 4)
                Kicker("Como pensar", tint: Palette.connectInk)
                ForEach(Array(explained.steps.enumerated()), id: \.offset) { i, step in
                    Text(verbatim: "\(i + 1). ") + Text(Markdown.rich(step))
                }
            }
        } else if model.explainFailed {
            if let reExplain = card.reExplain {
                Text(Markdown.rich(reExplain))
            } else {
                Text("Uma pausa de 30 segundos: não repita a resposta — pergunte o que a obriga a ser verdadeira. Que conceito anterior torna isso verdadeiro? Percorra um exemplo concreto e veja até onde a regra leva.")
            }
        } else {
            HStack(spacing: 8) {
                AtlasPulse(tint: Palette.connectInk, size: 14)
                Text("Explicando este cartão…").italic()
            }
        }
    }

    /// What the answer written before the flip came to (W4.3).
    private func suggestion(_ model: ReviewViewModel) -> some View {
        let tint = model.suggest.map { $0.grade == .good ? NodeState.mastered.color : NodeState.gap.color }
            ?? Palette.inkFaint
        return VStack(alignment: .leading, spacing: 4) {
            Kicker(model.suggest == nil ? "Lendo sua resposta…"
                   : model.suggest?.grade == .good ? "Voltou" : "Não voltou", tint: tint, size: 10)
            Text(verbatim: "“\(model.said.trimmed)”").font(.atlas(.serif, 15)).italic()
                .foregroundStyle(Palette.inkSoft)
            if let read = model.suggest?.read, !read.isEmpty {
                Text(verbatim: read).font(.atlas(.serif, 14.5)).foregroundStyle(Palette.inkSoft)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 12)
        .overlay(alignment: .leading) { Capsule().fill(tint).frame(width: 3) }
    }

    /// The question, its cloze blank answered in the mastered colour once the
    /// card is turned.
    private func question(_ model: ReviewViewModel, _ card: ReviewCard) -> Text {
        guard let cloze = model.filled(card) else { return Text(Markdown.rich(model.front(card))) }
        let answer = Text(Markdown.rich(cloze.answer)).foregroundStyle(NodeState.mastered.color).underline()
        let before = Text(Markdown.rich(cloze.before)), after = Text(Markdown.rich(cloze.after))
        return Text("\(before)\(answer)\(after)")
    }

    /// A miss doesn't only reschedule: the re-explanation is right here, and
    /// the reading is one tap away. The map is untouched.
    private func failed(_ card: ReviewCard) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Um cartão que falha não só reagenda — uma reexplicação de 30 segundos, bem aqui:")
                .font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkFaint)
            if let reExplain = card.reExplain {
                Text(Markdown.rich(reExplain))
                    .font(.atlas(.serif, 16)).foregroundStyle(Palette.ink).lineSpacing(4)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 15)
        .overlay(alignment: .leading) { Rectangle().fill(NodeState.learning.color).frame(width: 3) }
        .transition(.opacity.combined(with: .move(edge: .top)))
    }

    // MARK: - The dock

    @ViewBuilder
    private func dock(_ model: ReviewViewModel) -> some View {
        switch model.stage {
        case .question: EmptyView()
        case .reveal:
            Dock {
                // Anki's answer bar: interval over the name, worst to best. Four
                // in a row overflow at accessibility sizes; they stack.
                let row = typeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(spacing: 7)) : AnyLayout(HStackLayout(spacing: 7))
                row {
                    ForEach(ReviewGrade.allCases) { grade in
                        Button { model.grade(grade) } label: {
                            VStack(spacing: 2) {
                                // The real interval, written by the scheduler
                                // that will apply it — or nothing, never a guess.
                                Text(verbatim: model.interval(for: grade) ?? " ")
                                    .font(.atlas(.caps, 11)).foregroundStyle(Palette.inkMuted)
                                Text(grade.label).font(.atlas(.serif, 15, weight: .semibold))
                                    .foregroundStyle(grade.tint)
                            }
                            .frame(maxWidth: .infinity, minHeight: Metrics.cta)
                            .boxed(Palette.card, border: grade.tint)
                            // The judged answer's suggestion, ringed — never pressed.
                            .overlay {
                                if model.suggest?.grade == grade {
                                    RoundedRectangle(cornerRadius: 3).strokeBorder(grade.tint, lineWidth: 2)
                                }
                            }
                        }
                        .pressable()
                    }
                }
            }
        case .failed:
            Dock {
                CTAButton("Reensinar agora →", tint: Palette.accent) {
                    if let node = model.reteach() { navigator.navigate(to: .session(node, phase: .consume)) }
                }
                GhostButton("Agendar reensino · continuar") { model.advance() }
            }
        }
    }
}
