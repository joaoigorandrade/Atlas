import SwiftUI

/// Every question is asked open-ended first (`OpenAnswer.tsx`): the learner
/// writes in their own words and the `choice` judge maps that onto the option
/// index the closed path already keys on — or onto -1, "none of them", which
/// every caller scores as a miss. Consume's check and Explain's reply share it;
/// the mode switch beside it is the way to the options.
struct PhaseAnswerBox: View {
    @Binding var text: String
    @Binding var ownWords: Bool
    let placeholder: String
    let submitLabel: LocalizedStringKey
    let judging: Bool
    let error: String
    let dictation: Dictation
    let tint: Color
    let submit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            PhaseAnswerToggle(ownWords: $ownWords, tint: tint)
            if ownWords {
                AnswerEditor(text: $text, placeholder: placeholder, dictation: dictation,
                             minHeight: 72, tint: tint)
                    .disabled(judging)
                    .opacity(judging ? 0.6 : 1)
                CTAButton(judging ? "Lendo sua resposta…" : submitLabel, tint: tint, action: submit)
                    .disabled(judging || text.trimmed.isEmpty)
                if !error.isEmpty {
                    Text("\(error) — tente de novo, ou mude para Alternativas.")
                        .font(.atlas(.serif, 14))
                        .foregroundStyle(Palette.amberInk)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}

/// "Suas palavras | Alternativas" — `AnswerModeToggle`.
struct PhaseAnswerToggle: View {
    @Binding var ownWords: Bool
    let tint: Color

    var body: some View {
        HStack(spacing: 2) {
            segment("Suas palavras", on: true)
            segment("Alternativas", on: false)
        }
        .padding(2)
        .boxed(Palette.chipBg, border: Palette.hairline, radius: 3)
        .fixedSize()
    }

    private func segment(_ label: LocalizedStringKey, on: Bool) -> some View {
        let active = ownWords == on
        return Button { ownWords = on } label: {
            Text(label)
                .font(.atlas(.caps, 12))
                .foregroundStyle(active ? Palette.accentInk : Palette.inkMuted)
                .padding(.horizontal, 10)
                .frame(minHeight: 32)
                .background(active ? tint : .clear, in: .rect(cornerRadius: 2))
        }
        .pressable()
        .accessibilityAddTraits(active ? .isSelected : [])
    }
}

extension AtlasStore {
    /// The `choice` judge over the learner's own words: the option they
    /// expressed (-1 for none) and its one-line read of what they said.
    func judgeChoice(nodeLabel: String, question: String, options: [String],
                     answer: String) async throws -> (index: Int, read: String) {
        struct Judgement: Decodable, Sendable { let index: Int; let response: String? }
        let verdict: Judgement = try await api.judge("choice", [
            "topic": .string(subject), "nodeLabel": .string(nodeLabel),
            "question": .string(question), "options": .array(options.map(JSONValue.string)),
            "answer": .string(answer), "language": .string(AtlasAPI.language),
        ])
        return (verdict.index, verdict.response ?? "")
    }
}
