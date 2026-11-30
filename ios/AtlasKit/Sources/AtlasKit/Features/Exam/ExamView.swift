import Navigation
import SwiftUI

/// The mock exam that closes a map (PLAN-FLOW §6) — the web's `ExamView` at
/// phone width: setup → the paper, one question at a time → the result.
/// The paper is `AtlasStore.exam`; a saved one resumes where it was left.
struct ExamView: View {
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @State private var model: ExamViewModel?

    /// The exam's ink: gilt, the colour of a seal on a finished map.
    private let accent = Palette.gilt

    var body: some View {
        VStack(spacing: 0) {
            masthead
            if let model {
                ScrollView {
                    page(model)
                        .padding(.horizontal, Metrics.gutter)
                        .padding(.top, 28)
                        .padding(.bottom, 48)
                }
                .scrollDismissesKeyboard(.interactively)
                .animation(Motion.standard, value: model.session.stage)
                .animation(Motion.standard, value: model.session.index)
            } else {
                Spacer()
            }
        }
        .paper()
        .toolbar(.hidden, for: .navigationBar)
        .navigationBarBackButtonHidden()
        .task { if model == nil { model = ExamViewModel(store: store) } }
    }

    private var masthead: some View {
        TopBar {
            HStack(spacing: 10) {
                Button { navigator.pop() } label: {
                    Text("← Mapa")
                        .font(.atlas(.display, 15.5)).italic()
                        .foregroundStyle(Palette.inkMuted)
                        .frame(minHeight: Metrics.tap)
                        .contentShape(.rect)
                }
                .pressable()
                VStack(alignment: .leading, spacing: 2) {
                    Kicker("Simulado", tint: accent, size: 9.5)
                    Text(verbatim: store.subject)
                        .font(.atlas(.serif, 17)).foregroundStyle(Palette.ink).lineLimit(1)
                }
            }
        } trailing: {
            if let model, model.session.stage == .taking {
                Text("\(model.answered)/\(model.session.total) respondidas")
                    .font(.atlas(.serif, 13)).foregroundStyle(Palette.inkFaint)
            }
        }
    }

    @ViewBuilder
    private func page(_ model: ExamViewModel) -> some View {
        switch model.session.stage {
        case .setup, .writing:
            VStack(spacing: 22) {
                ExamSetupCard(model: model, accent: accent)
                if !store.exam.attempts.isEmpty { ExamHistoryCard(attempts: store.exam.attempts) }
            }
        case .taking:
            VStack(alignment: .leading, spacing: 14) {
                if model.session.error == .short {
                    Text("O resto desta prova não chegou — ela tem \(model.session.questions.count) questões.")
                        .font(.atlas(.serif, 14)).foregroundStyle(Palette.amberInk)
                }
                if let question = model.question {
                    ExamQuestionCard(model: model, question: question, accent: accent)
                        .id(question.id)
                }
            }
        case .done:
            ExamResults(model: model, accent: accent, open: openOnMap, exit: { navigator.pop() })
        }
    }

    /// Leave for the map with this concept's drawer open — the "rever" link.
    private func openOnMap(_ nodeId: String) {
        navigator.pop()
        if let node = store.graph.byId[nodeId] { navigator.openSheet(.nodeDetail(node)) }
    }
}

// MARK: - Setup

/// The exam's first page: how many questions, how hard. Nothing is written
/// until the learner presses start, so changing their mind costs nothing.
private struct ExamSetupCard: View {
    let model: ExamViewModel
    let accent: Color

    var body: some View {
        let session = model.session
        let writing = session.stage == .writing
        // A short paper is sat, not retried — only a paper that never came is news here.
        let failed = session.error == .write || session.error == .empty
        Card {
            VStack(alignment: .leading, spacing: 0) {
                Text("Simulado").font(.atlas(.display, 30)).foregroundStyle(Palette.ink)
                Text("Todos os conceitos deste mapa estão dominados. Faça uma prova sobre os \(model.concepts) — responda com suas palavras ou escolha entre as alternativas, e veja o gabarito só no fim.")
                    .font(.atlas(.serif, 16)).lineSpacing(4).foregroundStyle(Palette.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 10).padding(.bottom, 26)

                Kicker("Questões", size: 10.5).padding(.bottom, 9)
                HStack(spacing: 8) {
                    ForEach(examSizes, id: \.self) { n in
                        pill(Text(verbatim: "\(n)"), on: n == session.count) { model.configure(count: n) }
                    }
                }
                .padding(.bottom, 24)

                Kicker("Dificuldade", size: 10.5).padding(.bottom, 9)
                HStack(spacing: 8) {
                    ForEach(ExamDifficulty.allCases, id: \.self) { d in
                        pill(Text(d.name), on: d == session.difficulty) { model.configure(difficulty: d) }
                    }
                }
                Text(session.difficulty.note)
                    .font(.atlas(.serif, 14)).foregroundStyle(Palette.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 9)

                CTAButton(writing ? "Escrevendo sua prova…" : "Gerar meu simulado →", tint: accent) { model.start() }
                    .disabled(writing)
                    .padding(.top, 26)
                Group {
                    if writing {
                        AtlasPulse(size: 15)
                    } else if failed {
                        Text(session.error == .empty ? "A prova veio sem questões. Tente de novo." : "A prova não chegou. Tente de novo.")
                            .foregroundStyle(Palette.dangerInk)
                    } else {
                        Text("Cerca de \(model.minutes) min").foregroundStyle(Palette.inkFaint)
                    }
                }
                .font(.atlas(.serif, 13))
                .frame(maxWidth: .infinity)
                .padding(.top, 10)
            }
            .padding(.horizontal, 22).padding(.top, 26).padding(.bottom, 22)
            .disabled(writing)
        }
    }

    private func pill(_ label: Text, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            label
                .font(.atlas(.caps, 15)).tracking(0.6)
                .foregroundStyle(on ? Palette.accentInk : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: Metrics.tap)
                .boxed(on ? accent : Palette.card, border: on ? accent : Palette.hairlineStrong, radius: 3)
        }
        .pressable()
        .accessibilityAddTraits(on ? [.isSelected] : [])
    }
}

extension ExamDifficulty {
    var name: LocalizedStringKey {
        switch self { case .easy: "Fácil"; case .medium: "Média"; case .hard: "Difícil" }
    }
    var spoken: String {
        switch self {
        case .easy: String(localized: "Fácil")
        case .medium: String(localized: "Média")
        case .hard: String(localized: "Difícil")
        }
    }
    var note: LocalizedStringKey {
        switch self {
        case .easy: "Reconhecimento — o que é cada conceito e quando se aplica."
        case .medium: "Aplicação — casos curtos para trabalhar cada conceito."
        case .hard: "Nível de prova — vários passos, casos novos, conceitos combinados."
        }
    }
}

// MARK: - History

/// The papers already sat on this map: a bar per paper, oldest to newest, with
/// the pass line dashed across, and the last few listed beneath.
private struct ExamHistoryCard: View {
    let attempts: [ExamAttempt]
    private let chartHeight: CGFloat = 64

    var body: some View {
        let best = attempts.map(\.pct).max() ?? 0
        let last = attempts.last
        Card {
            VStack(alignment: .leading, spacing: 12) {
                Kicker("Suas provas neste mapa", size: 10)
                Text("Melhor \(best)% · Última \(last?.pct ?? 0)% · aprovação \(examPassPct)%")
                    .font(.atlas(.caps, 12)).foregroundStyle(Palette.inkMuted)
                chart
                VStack(spacing: 6) {
                    ForEach(attempts.suffix(4).reversed()) { a in
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            Text(verbatim: ISODate.parse(a.at)?.formatted(.dateTime.day().month(.abbreviated)) ?? "")
                                .font(.atlas(.caps, 12)).foregroundStyle(Palette.inkFaint)
                                .frame(minWidth: 52, alignment: .leading)
                            Text("\(a.total) questões · \(a.difficulty.spoken)")
                                .font(.atlas(.serif, 14)).foregroundStyle(Palette.inkSoft)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            Text(verbatim: "\(a.pct)%")
                                .font(.atlas(.caps, 12.5)).foregroundStyle(ink(a.pct))
                        }
                    }
                }
            }
            .padding(.horizontal, 20).padding(.vertical, 20)
        }
    }

    private var chart: some View {
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(attempts) { a in
                UnevenRoundedRectangle(topLeadingRadius: 2, topTrailingRadius: 2)
                    .fill(ink(a.pct))
                    .frame(maxWidth: 28)
                    .frame(height: max(2, chartHeight * CGFloat(a.pct) / 100))
                    .opacity(a.id == attempts.last?.id ? 1 : 0.55)
            }
        }
        .frame(maxWidth: .infinity, minHeight: chartHeight, maxHeight: chartHeight, alignment: .bottomLeading)
        .overlay(alignment: .bottom) {
            Rectangle().fill(Palette.hairlineStrong).frame(height: 1)
        }
        .overlay(alignment: .bottom) {
            Line().stroke(Palette.hairlineStrong, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                .frame(height: 1)
                .offset(y: -chartHeight * CGFloat(examPassPct) / 100)
        }
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: attempts.map { "\($0.pct)%" }.joined(separator: ", ")))
    }

    private func ink(_ pct: Int) -> Color { pct >= examPassPct ? NodeState.mastered.color : NodeState.shaky.color }

    private struct Line: Shape {
        func path(in rect: CGRect) -> Path {
            Path { $0.move(to: CGPoint(x: 0, y: rect.midY)); $0.addLine(to: CGPoint(x: rect.maxX, y: rect.midY)) }
        }
    }
}

// MARK: - The question

/// One question of the paper. Asked open-ended first: the learner's own words
/// are judged onto the option they mean, and the choices are one toggle away.
/// Nothing says right or wrong here — the key is shown at the end.
private struct ExamQuestionCard: View {
    @Bindable var model: ExamViewModel
    let question: ExamQuestion
    let accent: Color

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center, spacing: 12) {
                    Kicker("Questão \(model.session.index + 1) de \(model.session.total)", tint: accent, size: 10.5)
                    Spacer(minLength: 0)
                    toggle
                }
                .padding(.bottom, 14)
                Kicker(verbatim: model.label(question.nodeId), size: 9.5).padding(.bottom, 8)
                Text(Markdown.rich(question.q))
                    .font(.atlas(.serif, 19)).lineSpacing(5).foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 20)

                if model.showOpen { open } else { choices }

                HStack(spacing: 10) {
                    if model.session.index > 0 {
                        Button("← Anterior") { model.back() }
                            .font(.atlas(.caps, 15)).foregroundStyle(Palette.inkMuted)
                            .frame(minHeight: Metrics.tap)
                            .pressable()
                    }
                    CTAButton(model.session.waiting ? "Escrevendo a próxima questão…"
                              : model.isLast ? "Terminar simulado →" : "Próxima questão →",
                              tint: accent) { model.next() }
                        .disabled(!model.canNext)
                }
                .padding(.top, 22)
            }
            .padding(.horizontal, 20).padding(.top, 22).padding(.bottom, 20)
        }
    }

    /// "Suas palavras" / "Alternativas" — the web's `AnswerModeToggle`.
    private var toggle: some View {
        HStack(spacing: 2) {
            segment("Suas palavras", .open)
            segment("Alternativas", .choices)
        }
        .padding(2)
        .boxed(Palette.chipBg, border: Palette.hairline, radius: 3)
    }

    private func segment(_ title: LocalizedStringKey, _ mode: ExamViewModel.Mode) -> some View {
        let on = model.mode == mode
        return Button { model.mode = mode } label: {
            Text(title)
                .font(.atlas(.caps, 11)).tracking(0.4)
                .foregroundStyle(on ? Palette.accentInk : Palette.inkMuted)
                .padding(.horizontal, 10).padding(.vertical, 5)
                .background(on ? accent : .clear, in: .rect(cornerRadius: 2))
        }
        .pressable()
        .accessibilityAddTraits(on ? [.isSelected] : [])
    }

    private var open: some View {
        VStack(alignment: .leading, spacing: 10) {
            AnswerEditor(text: $model.draft, placeholder: String(localized: "Sua resposta, com suas palavras…"),
                         dictation: model.dictation, minHeight: 96, tint: accent)
                .disabled(model.isJudging)
                .opacity(model.isJudging ? 0.6 : 1)
            CTAButton(model.isJudging ? "Lendo sua resposta…" : "Registrar resposta →", tint: accent) { model.submit() }
                .disabled(model.isJudging || model.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            if model.judgeFailed {
                Text("Não conseguimos ler sua resposta — tente de novo, ou mude para Alternativas.")
                    .font(.atlas(.serif, 13)).foregroundStyle(Palette.amberInk)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var choices: some View {
        VStack(alignment: .leading, spacing: 8) {
            if model.mode == .open {
                Text(model.pick == -1 ? "Nenhuma das alternativas — vai contar como erro."
                     : model.written != nil ? "Entendida como:" : "Sua escolha:")
                    .font(.atlas(.serif, 13)).foregroundStyle(Palette.inkMuted)
            }
            ForEach(Array(question.opts.enumerated()), id: \.offset) { i, opt in
                // In own-words mode only the option their answer was read as shows.
                if model.mode == .choices || model.pick == i {
                    option(i, opt, chosen: model.pick == i)
                }
            }
            if model.mode == .open {
                Button("Mudar resposta") { model.rewrite() }
                    .font(.atlas(.caps, 15)).foregroundStyle(Palette.inkMuted)
                    .frame(maxWidth: .infinity, minHeight: Metrics.tap)
                    .pressable()
            }
        }
    }

    private func option(_ i: Int, _ text: String, chosen: Bool) -> some View {
        Button { model.choose(i) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(verbatim: ["A", "B", "C", "D"][min(i, 3)])
                    .font(.atlas(.caps, 16)).foregroundStyle(chosen ? accent : Palette.inkFaint)
                Text(Markdown.rich(text))
                    .font(.atlas(.serif, 16)).lineSpacing(3).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 15).padding(.vertical, 13)
            .frame(maxWidth: .infinity, minHeight: Metrics.tap, alignment: .leading)
            .boxed(chosen ? accent.opacity(0.12) : Palette.card,
                   border: chosen ? accent : Palette.hairlineStrong, radius: 3)
        }
        .pressable()
        .allowsHitTesting(model.mode == .choices)
        .accessibilityAddTraits(chosen ? [.isSelected] : [])
    }
}

// MARK: - Results

/// The exam's last page: the score, the concepts it found weak, and the key —
/// every question with what they answered, what was right, and why.
private struct ExamResults: View {
    let model: ExamViewModel
    let accent: Color
    let open: (String) -> Void
    let exit: () -> Void

    var body: some View {
        let score = model.score
        let session = model.session
        VStack(alignment: .leading, spacing: 22) {
            Card {
                VStack(spacing: 6) {
                    Kicker("Resultado", size: 10.5)
                    Text(verbatim: "\(score.pct)%")
                        .font(.atlas(.display, 64))
                        .foregroundStyle(score.passed ? NodeState.mastered.color : NodeState.shaky.color)
                    Text("\(score.correct) de \(score.total) corretas").font(.atlas(.serif, 17)).foregroundStyle(Palette.ink)
                    Text(score.passed
                         ? "Aprovado — \(examPassPct)% ou mais. O mapa se sustenta numa prova, não só nas próprias fases."
                         : "Abaixo de \(examPassPct)% — os conceitos abaixo são onde voltar antes da prova de verdade.")
                        .font(.atlas(.serif, 15)).foregroundStyle(Palette.inkSoft).padding(.top, 6)
                    if let previous = model.previous {
                        trend(score.pct - previous.pct, previous.pct)
                            .font(.atlas(.serif, 14)).foregroundStyle(Palette.inkMuted)
                    }
                }
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 22).padding(.vertical, 26)
            }

            Card {
                VStack(alignment: .leading, spacing: 10) {
                    Kicker("Por conceito · os mais fracos primeiro", size: 10).padding(.bottom, 2)
                    ForEach(score.byConcept, id: \.nodeId) { row in
                        let share = Double(row.correct) / Double(row.total)
                        HStack(spacing: 12) {
                            Text(verbatim: model.label(row.nodeId))
                                .font(.atlas(.serif, 15)).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            Text(verbatim: "\(row.correct)/\(row.total)")
                                .font(.atlas(.caps, 12))
                                .foregroundStyle(share == 1 ? NodeState.mastered.color
                                                 : share >= 0.5 ? Palette.amberInk : NodeState.gap.color)
                            if share < 1 {
                                Button("Abrir no mapa →") { open(row.nodeId) }
                                    .font(.atlas(.caps, 13.5)).foregroundStyle(Palette.inkMuted)
                                    .frame(minHeight: Metrics.tap)
                                    .pressable()
                            }
                        }
                    }
                }
                .padding(.horizontal, 20).padding(.vertical, 20)
            }

            Kicker("O gabarito", size: 10).padding(.top, 4)
            ForEach(Array(session.questions.enumerated()), id: \.element.id) { i, q in
                key(i, q, pick: session.picks[q.id] ?? -1, wrote: session.written[q.id])
            }

            VStack(spacing: 10) {
                CTAButton("Nova prova, mesmas configurações", tint: accent) { model.start() }
                GhostButton("Mudar tamanho ou dificuldade") { model.toSetup() }
                Button("Voltar ao mapa", action: exit)
                    .font(.atlas(.caps, 15)).foregroundStyle(Palette.inkMuted)
                    .frame(maxWidth: .infinity, minHeight: Metrics.tap)
                    .pressable()
            }
        }
    }

    private func trend(_ delta: Int, _ pct: Int) -> Text {
        if delta == 0 { return Text("Igual à sua última prova (\(pct)%).") }
        return delta > 0
            ? Text("Subiu \(delta) pontos desde a última prova (\(pct)%).")
            : Text("Caiu \(-delta) pontos desde a última prova (\(pct)%).")
    }

    /// "3. " in the faint caps of a numeral, then the question.
    private func numbered(_ i: Int, _ q: String) -> AttributedString {
        var n = AttributedString("\(i + 1). ")
        n.font = .atlas(.caps, 12)
        n.foregroundColor = Palette.inkFaint
        return n + Markdown.rich(q)
    }

    private func key(_ i: Int, _ q: ExamQuestion, pick: Int, wrote: String?) -> some View {
        let right = pick == q.correctIndex
        return Card {
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(verbatim: right ? "✓" : "✗")
                        .font(.atlas(.serif, 15))
                        .foregroundStyle(right ? NodeState.mastered.color : NodeState.gap.color)
                        .accessibilityHidden(true)
                    Text(numbered(i, q.q)).font(.atlas(.serif, 16)).foregroundStyle(Palette.ink).lineSpacing(3)
                }
                .padding(.bottom, 6)
                VStack(alignment: .leading, spacing: 4) {
                    if let wrote {
                        Text("Você escreveu: “\(wrote)”").italic().foregroundStyle(Palette.inkMuted)
                    }
                    if !right {
                        Group {
                            if q.opts.indices.contains(pick) {
                                Text("Sua resposta: \(Markdown.plain(q.opts[pick]))")
                            } else {
                                Text("Sua resposta: Nenhuma alternativa correspondente")
                            }
                        }
                        .foregroundStyle(NodeState.gap.color)
                    }
                    Text("Resposta correta: \(Markdown.plain(q.opts[q.correctIndex]))")
                        .foregroundStyle(NodeState.mastered.color)
                    Text(Markdown.rich(q.explain)).foregroundStyle(Palette.inkMuted).padding(.top, 4)
                }
                .font(.atlas(.serif, 14.5)).lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.leading, 25)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 18).padding(.vertical, 18)
        }
    }
}
