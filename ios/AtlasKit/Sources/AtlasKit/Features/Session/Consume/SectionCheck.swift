import SwiftUI

/// The check that closes a section — and, asked before it, its pretest (W3.3).
/// Mirrors `SectionCheck.tsx`: asked in the learner's own words first, answered
/// once. A miss shows the right answer, is kept for the recap, and the reading
/// goes on. As a pretest it never reveals the answer, and the answer is held
/// for a confidence tap before it counts — placed after it is given and before
/// anything says whether it was right, the order that makes a confident miss
/// the one that sticks.
///
/// Every section on the page keeps its check; only the deepest one's is live.
struct SectionCheck: View {
    let check: ConsumePrediction
    /// The section this check closes.
    let id: String
    @Bindable var model: ConsumeViewModel

    var body: some View {
        let live = model.chunk?.id == id
        let pretest = live && model.pretesting
        let answer = model.answers[id]
        let held = live ? model.held : nil
        let passed = answer?.correct == true
        let tint = passed ? NodeState.mastered.color : NodeState.learning.color
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Circle().fill(tint).frame(width: 6, height: 6)
                Kicker(passed ? "Entendido" : answer != nil ? "Ainda não"
                       : pretest ? "Antes de ler" : "Antes de continuar", tint: tint)
            }

            Text(Markdown.rich(check.q))
                .font(.atlas(.serif, 19))
                .lineSpacing(4)
                .foregroundStyle(Palette.ink)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 12)

            if let held {
                Kicker("Sua resposta", tint: NodeState.learning.color).padding(.top, 14)
                Text(Markdown.rich(held.said ?? check.opts[safe: held.oi]?.label ?? ""))
                    .font(.atlas(.serif, 16))
                    .foregroundStyle(Palette.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 4)
                confidence.padding(.top, 18)
                    .transition(.opacity.combined(with: .move(edge: .bottom)))
            } else {
                if answer == nil {
                    (pretest
                        ? Text("Arrisque primeiro — uma tentativa. Se você já sabe, esta seção se recolhe; errar faz a leitura fixar.")
                        : model.guessMissed(id)
                            ? Text("Seu palpite antes da leitura errou — agora responda com o que leu.")
                            : Text("Responda com o que você acabou de ler — uma tentativa, e a leitura segue."))
                        .font(.atlas(.serif, 14))
                        .foregroundStyle(Palette.inkFaint)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 6)
                    PhaseAnswerBox(text: $model.draft, ownWords: $model.ownWords,
                                   placeholder: String(localized: "Responda com suas próprias palavras…"),
                                   submitLabel: "Enviar resposta →", judging: model.judging,
                                   error: model.judgeError, dictation: model.dictation,
                                   tint: NodeState.learning.color) { model.submitOwnWords() }
                        .padding(.top, 12)
                }
                if answer != nil || !model.ownWords {
                    VStack(spacing: 9) {
                        ForEach(Array(check.opts.enumerated()), id: \.offset) { option, opt in
                            ChoiceRow(Markdown.plain(opt.label), mark: mark(option, answer),
                                      chosen: answer?.oi == option, enabled: answer == nil) {
                                pretest ? model.guess(option) : model.pick(option)
                            }
                            .opacity(answer != nil && mark(option, answer) == .unmarked ? 0.5 : 1)
                        }
                    }
                    .padding(.top, 14)
                }
            }

            if let answer { verdict(answer.correct, read: live ? model.read : "").padding(.top, 14).transition(.opacity) }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .boxed(Palette.card, border: passed ? NodeState.mastered.color.opacity(0.4)
                                            : NodeState.learning.color.opacity(0.28),
               radius: Metrics.cardRadius)
        .animation(Motion.standard, value: held?.oi)
        .animation(Motion.standard, value: answer)
    }

    /// Once answered, the right option is marked either way, and a wrong pick.
    private func mark(_ option: Int, _ answer: CheckAnswer?) -> ChoiceMark {
        guard let answer else { return .unmarked }
        if check.opts[safe: option]?.correct == true { return .right }
        return answer.oi == option ? .wrong : .unmarked
    }

    private func verdict(_ correct: Bool, read: String) -> some View {
        let tint = correct ? NodeState.mastered.color : NodeState.shaky.color
        return VStack(alignment: .leading, spacing: 6) {
            if !read.isEmpty {
                Text(verbatim: read).italic()
            }
            Text(Markdown.rich(correct ? check.right : check.wrong))
            if !correct {
                Text("A resposta certa está marcada acima — o resumo vai lembrar desta.")
            }
        }
        .font(.atlas(.serif, 14.5))
        .lineSpacing(3)
        .foregroundStyle(Palette.inkSoft)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 13)
        .overlay(alignment: .leading) { Capsule().fill(tint).frame(width: 3) }
    }

    /// `ConfidenceGate`: three taps, all alike — a highlighted answer is a
    /// suggested one. `CONFIDENCE_FELT` order.
    private var confidence: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Quão seguro você está dessa resposta?")
                .font(.atlas(.serif, 17))
                .foregroundStyle(Palette.ink)
                .fixedSize(horizontal: false, vertical: true)
            ForEach(Self.sure.indices, id: \.self) { stake in
                ChoiceRow(Self.sure[stake]) { model.bet(stake) }
            }
        }
    }

    private static var sure: [String] {
        [String(localized: "Não tenho certeza"), String(localized: "Bastante seguro"),
         String(localized: "Muito seguro")]
    }
}
