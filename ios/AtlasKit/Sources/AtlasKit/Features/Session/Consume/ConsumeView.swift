import Navigation
import SwiftUI

/// "Consume" (screen 14) — the reading phase. Sections land one at a time and
/// are read in order; the section's check gates its Continue, and the four
/// lenses open a model view over the prose rather than swapping it underneath
/// the learner.
struct ConsumeView: View {
    let session: SessionViewModel
    @Environment(AtlasStore.self) private var store
    @EnvironmentObject private var navigator: AtlasNavigator
    @State private var model: ConsumeViewModel?

    var body: some View {
        Group {
            if let model {
                content(model).transition(.arrival)
            } else {
                Waiting("Escrevendo sua leitura…")
            }
        }
        .paper()
        // The wait and the pass are one screen arriving, not two screens
        // swapping: the shape fades out under the prose that lands over it.
        .animation(Motion.enter, value: model == nil)
        .task {
            let model = model ?? ConsumeViewModel(session: session, api: store.api)
            self.model = model
            await model.load()
        }
        // The back swipe leaves without the phase bar's stop.
        .onDisappear { model?.stopReadAloud() }
    }

    @ViewBuilder
    private func content(_ model: ConsumeViewModel) -> some View {
        @Bindable var model = model
        VStack(spacing: 0) {
            // The clip stops on the way out. A read-aloud parked in its own
            // sleep otherwise keeps speaking over the map the learner just
            // went back to.
            PhaseBar(.consume, title: model.node.label,
                     back: { model.stopReadAloud(); navigator.pop() }) {
                if store.readAloudOn, !model.recap { speaker(model) }
                // The escape hatch, always open: nobody should have to read
                // past what they already know to prove they know it.
                if !model.recap {
                    Button { model.knowIt() } label: {
                        Text("Já sei isso →")
                            .font(.atlas(.caps, 13))
                            .foregroundStyle(Palette.inkMuted)
                            .frame(minHeight: Metrics.tap)
                    }
                    .pressable()
                }
            }

            if model.recap {
                recap(model).transition(.opacity)
            } else {
                reading(model)
            }
        }
        .animation(Motion.enter, value: model.recap)
        // A section is a page turn, and the check's verdict lands under it.
        .animation(Motion.standard, value: model.index)
        .animation(Motion.standard, value: model.answer)
        .animation(Motion.standard, value: model.reachedEnd)
        .animation(Motion.standard, value: model.folded)
        // A right answer and a miss are different events, and the wrist is the
        // one place the learner reads them without looking.
        .sensoryFeedback(trigger: model.grade) { _, new in
            guard let new else { return nil }
            return new ? SensoryFeedback.success : SensoryFeedback.warning
        }
        .sheet(item: $model.lens) { request in
            ModelLensView(request: request, node: model.node)
                .presentationDetents([.medium, .large])
                .drawer()
                .environment(store)
        }
    }

    @ViewBuilder
    private func reading(_ model: ConsumeViewModel) -> some View {
        VStack(spacing: 0) {
            // The rail is also the way back: a section already read is one tap
            // away, instead of the back arrow (which leaves the pass) being the
            // only thing to press. Mirrors the web's jump-to-section rail.
            SegmentBar(model.rail, height: 3, value: model.railValue) { model.revisit($0) }
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 10)
                // The scroll clips against the rail, so without a gap the prose
                // is sheared off flush under it as it passes.
                .padding(.bottom, 8)

            // A read-aloud that fails in silence reads as a dead button.
            if !model.speaker.message.isEmpty {
                Text(verbatim: model.speaker.message)
                    .font(.atlas(.serif, 14))
                    .foregroundStyle(Palette.amberInk)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, Metrics.gutter)
                    .padding(.top, 8)
            }

            if let chunk = model.chunk {
                ScrollView {
                    section(chunk, model)
                        .padding(.horizontal, Metrics.gutter)
                        .padding(.top, 22)
                        .padding(.bottom, 28)
                }
                .id(chunk.id)
                .transition(turn(back: model.goingBack))
                dock(model)
            } else {
                Waiting(verbatim: model.waitingCopy, spinning: model.message.isEmpty)
                // A pass that failed with nothing at all still gets a retry —
                // the back arrow was the whole affordance here.
                if !model.message.isEmpty {
                    GhostButton("Tentar de novo") { Task { await model.load() } }
                        .disabled(model.writing)
                        .padding(.horizontal, Metrics.gutter)
                        .padding(.bottom, 28)
                }
            }
        }
    }

    /// A section turn, in the direction it was taken.
    private func turn(back: Bool) -> AnyTransition {
        .asymmetric(
            insertion: .move(edge: back ? .leading : .trailing).combined(with: .opacity),
            removal: .move(edge: back ? .trailing : .leading).combined(with: .opacity)
        )
    }

    private func speaker(_ model: ConsumeViewModel) -> some View {
        Button { model.toggleReadAloud() } label: {
            Image(systemName: model.speaker.speaking ? "speaker.wave.2.fill" : "speaker.wave.2")
                .font(.system(size: 17))
                .foregroundStyle(model.speaker.speaking ? Palette.accent : Palette.inkMuted)
                .contentTransition(.symbolEffect(.replace))
                .symbolEffect(.variableColor.iterative, isActive: model.speaker.speaking)
                .frame(width: Metrics.tap, height: Metrics.tap)
        }
        .pressable()
        .animation(Motion.snap, value: model.speaker.speaking)
        .accessibilityLabel("Ouvir esta seção")
        .disabled(model.chunk?.settled != true)
        .opacity(model.speaker.loading ? 0.4 : 1)
    }

    // MARK: - One section

    @ViewBuilder
    private func section(_ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            // The reading opens on its question: the topic over the concept,
            // as the web's phone reading does.
            if model.index == 0 {
                Kicker(verbatim: store.subject, size: 11)
                Text(verbatim: model.node.label)
                    .font(.atlas(.display, 32))
                    .foregroundStyle(Palette.ink)
                    .padding(.top, 8)
                    .padding(.bottom, 18)
            }
            HStack(alignment: .firstTextBaseline) {
                Kicker(verbatim: chunk.kicker)
                Spacer(minLength: 12)
                if chunk.settled, !model.pretesting {
                    Button { model.toggleFold() } label: {
                        Text(model.folded ? "Mostrar seção completa →" : "Pular — já sei isso")
                            .font(.atlas(.serif, 13))
                            .foregroundStyle(Palette.inkFaint)
                            .frame(minHeight: Metrics.tap)
                    }
                    .pressable()
                }
            }
            if let note = model.pretestNote {
                Kicker(note, tint: model.guessMissed ? NodeState.shaky.color : Phase.consume.tint)
                    .padding(.top, 8)
                if model.confidentMiss {
                    Text("Você estava muito seguro. Um erro com certeza é o que mais fixa quando você lê a correção.")
                        .font(.atlas(.serif, 14.5))
                        .foregroundStyle(Palette.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 4)
                }
            }
            // The section's check comes first (W3.3); the prose waits behind it.
            if model.pretesting, let check = chunk.check {
                SectionCheck(check: check, model: model).padding(.top, 14)
            } else if model.folded {
                // Folded to its takeaway — the learner had it, or skipped it.
                Text(Markdown.rich(chunk.takeaway))
                    .font(.atlas(.serif, 16.5))
                    .foregroundStyle(Palette.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.leading, 14)
                    .overlay(alignment: .leading) { Rectangle().fill(Palette.hairlineStrong).frame(width: 3) }
                    .padding(.top, 12)
                endMark(model)
                closing(chunk, model)
            } else {
                reading(chunk, model)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// The section itself — prose, example, takeaway, the ask, the lenses.
    @ViewBuilder
    private func reading(_ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(chunk.body.enumerated()), id: \.offset) { index, paragraph in
                // The last paragraph of a section still being written ends on a
                // caret, where the next words are about to appear.
                // ponytail: concatenated rather than blinking — a `Text` run
                // cannot carry its own animation.
                let caret = chunk.settled || index < chunk.body.count - 1
                    ? Text(verbatim: "")
                    : Text(verbatim: "\u{258C}").foregroundStyle(Palette.accent)
                Text("\(Text(index == 0 ? Self.rubricated(paragraph) : Markdown.rich(paragraph)))\(caret)")
                    .font(.atlas(.serif, 18.5))
                    .lineSpacing(6)
                    .foregroundStyle(Palette.ink)
                    .padding(.top, 14)
            }

            if let figure = chunk.figure {
                FigureView(figure, caption: chunk.diagram).padding(.top, 20)
            }

            if let example = chunk.example {
                Kicker("Exemplo").padding(.top, 22)
                Text(Markdown.rich(example.title)).font(.atlas(.serif, 17)).foregroundStyle(Palette.ink).padding(.top, 8)
                if chunk.settled { ExampleImage(example: example).padding(.top, 10) }
                ForEach(Array(example.steps.enumerated()), id: \.offset) { step, text in
                    HStack(alignment: .top, spacing: 10) {
                        Text(verbatim: "\(step + 1)").font(.atlas(.caps, 12.5)).foregroundStyle(Palette.inkFaint)
                        Text(Markdown.rich(text)).font(.atlas(.serif, 15.5)).foregroundStyle(Palette.inkSoft)
                    }
                    .padding(.top, 8)
                }
            }

            // Nothing past the prose exists on a section still being written.
            if chunk.settled {
                VStack(alignment: .leading, spacing: 6) {
                    Kicker("Ideia central", tint: Palette.accent, size: 10)
                    Text(Markdown.rich(chunk.takeaway))
                        .font(.atlas(.serif, 17))
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .boxed(Palette.accentBg, border: Palette.accent.opacity(0.18), radius: 3)
                .padding(.top, 20)
                endMark(model)

                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    if let cite = chunk.cite {
                        Text("para ler depois · \(cite)")
                            .font(.atlas(.serif, 13))
                            .foregroundStyle(Palette.inkFaint)
                    }
                    Spacer(minLength: 0)
                    Button { model.openPassage() } label: {
                        Text("Perguntar sobre esta seção →")
                            .font(.atlas(.serif, 14))
                            .foregroundStyle(Palette.accent)
                            .frame(minHeight: Metrics.tap)
                    }
                    .pressable()
                }
                .padding(.top, 8)

                // The lenses go with it — a model view is generated *from* the
                // section, so one opened over half of it walks half the material.
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 8, alignment: .leading)],
                          alignment: .leading, spacing: 8) {
                    ForEach(AltKey.allCases) { key in
                        let preferred = model.preferredLens == key
                        Button { model.open(key) } label: {
                            Text(key.label)
                                .font(.atlas(.caps, 13.5))
                                .foregroundStyle(preferred ? Palette.accent : Palette.inkMuted)
                                .frame(maxWidth: .infinity, minHeight: Metrics.tap)
                                .boxed(preferred ? Palette.accentBg : Palette.card,
                                       border: preferred ? Palette.accent.opacity(0.4) : Palette.hairlineStrong,
                                       radius: 3)
                        }
                        .pressable()
                        .accessibilityHint(preferred ? Text("Sua preferência") : Text(verbatim: ""))
                    }
                }
                .padding(.top, 6)

                if let ask = model.passage, ask.chunkId == chunk.id {
                    passage(ask, chunk, model).padding(.top, 18).transition(.opacity)
                }
            }
            closing(chunk, model)
        }
        // Prose read while it was still being written is never pretested.
        .task(id: chunk.settled) { if !chunk.settled { model.sawWriting(chunk.id) } }
    }

    /// The check appears once the end of the section has been on screen — a
    /// gate answerable without scrolling past the prose no longer implies
    /// reading. Watched on a mark, not on the takeaway: at accessibility sizes
    /// a takeaway taller than the screen never showed enough of itself.
    private func endMark(_ model: ConsumeViewModel) -> some View {
        Color.clear.frame(height: 1).onScrollVisibilityChange { if $0 { model.reachEnd() } }
    }

    /// The section's receipt, its printer's flower, and a stalled stream's notice.
    @ViewBuilder
    private func closing(_ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        if let check = chunk.check, model.answer != nil || model.reachedEnd {
            SectionCheck(check: check, model: model)
                .padding(.top, 24)
                .transition(.opacity.combined(with: .move(edge: .bottom)))
        }
        if chunk.settled {
            HStack(spacing: 12) {
                Rectangle().fill(Palette.ink.opacity(0.2)).frame(height: 1)
                Text(verbatim: "❦").font(.atlas(.display, 18)).foregroundStyle(Palette.ink.opacity(0.55))
                Rectangle().fill(Palette.ink.opacity(0.2)).frame(height: 1)
            }
            .padding(.top, 32)
            .accessibilityHidden(true)
        }
        if model.incomplete { incomplete(model).padding(.top, 24) }
    }

    /// "Ask about this" — `PassagePanel`, on the keyboard path (the whole section).
    private func passage(_ ask: PassageAsk, _ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        @Bindable var model = model
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Kicker("Sobre esta seção", tint: Palette.accent, size: 10)
                Spacer()
                Button { model.closePassage() } label: {
                    Text("Fechar").font(.atlas(.serif, 13)).foregroundStyle(Palette.inkFaint)
                        .frame(minHeight: Metrics.tap)
                }
                .pressable()
            }
            switch ask.status {
            case .composing:
                AnswerEditor(text: $model.question,
                             placeholder: String(localized: "O que não ficou claro? Pergunte com suas palavras…"),
                             dictation: model.dictation, minHeight: 60)
                CTAButton(model.question.trimmed.isEmpty ? "Explicar isto →" : "Perguntar →") { model.ask() }
                if let seed = chunk.ask, !seed.isEmpty, model.question.trimmed.isEmpty {
                    Button { model.question = seed } label: {
                        Text("Não sabe o que perguntar?")
                            .font(.atlas(.serif, 13.5)).underline()
                            .foregroundStyle(Palette.inkMuted)
                            .frame(minHeight: Metrics.tap)
                    }
                    .pressable()
                }
            default:
                if !ask.question.isEmpty {
                    Text(verbatim: ask.question).font(.atlas(.serif, 14)).foregroundStyle(Palette.inkMuted)
                }
                ForEach(Array(ask.parts.enumerated()), id: \.offset) { _, part in
                    Text(Markdown.rich(part))
                        .font(.atlas(.serif, 16.5))
                        .lineSpacing(5)
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if ask.status == .asking, ask.parts.isEmpty {
                    Text("Lendo o trecho…").font(.atlas(.serif, 13)).foregroundStyle(Palette.inkGhost)
                }
                if ask.status == .failed {
                    Text("Não consegui responder essa.").font(.atlas(.serif, 14)).foregroundStyle(Palette.amberInk)
                    GhostButton("Perguntar de novo") { model.ask() }
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.accentBg, in: .rect(cornerRadius: 3))
        .overlay(alignment: .leading) { Rectangle().fill(Palette.accent).frame(width: 3) }
    }

    /// A reading opens on a rubricated initial (`.at-dropcap`).
    // ponytail: a raised initial, not a dropped one — `Text` can't float a
    // letter beside two lines of reflowing markdown.
    private static func rubricated(_ paragraph: String) -> AttributedString {
        guard let first = paragraph.first, first.isLetter else { return Markdown.rich(paragraph) }
        var initial = AttributedString(String(first))
        initial.font = .atlas(.display, 40)
        initial.foregroundColor = Palette.rubric
        return initial + Markdown.rich(String(paragraph.dropFirst()))
    }

    /// The notice under the last section that landed, and the retry.
    private func incomplete(_ model: ConsumeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(verbatim: model.message)
                .font(.atlas(.serif, 15))
                .lineSpacing(3)
                .foregroundStyle(Palette.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            GhostButton("Tentar de novo") { Task { await model.load() } }
                .disabled(model.writing)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .boxed(Palette.card, border: Palette.amberInk.opacity(0.3), radius: Metrics.cardRadius)
    }

    // MARK: - The recap

    /// The closing beat: what the reading added, before the next phase starts
    /// working from it.
    private func recap(_ model: ConsumeViewModel) -> some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Kicker("Sessão · Consume — concluída", tint: Palette.accent, size: 11)
                    Text("Isso foi \(model.node.label).")
                        .font(.atlas(.display, 32))
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 10)
                    Group {
                        if let next = model.nextLabel {
                            Text("Tudo abaixo saiu da leitura que você acabou de fazer. \(next) começa daqui, e trabalha em cima disso sem deixar você olhar de volta.")
                        } else {
                            Text("Você já percorreu este conceito. A revisão evita que ele se apague.")
                        }
                    }
                    .font(.atlas(.serif, 15))
                    .foregroundStyle(Palette.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 10)
                    Text("Seções lidas: \(model.sectionsRead) · ~\(model.readMinutes) min")
                        .font(.atlas(.caps, 12))
                        .foregroundStyle(Palette.inkMuted)
                        .padding(.top, 14)

                    Kicker("O que você leva daqui", size: 10).padding(.top, 30)
                    ForEach(Array(model.recapRows.enumerated()), id: \.offset) { i, row in
                        HStack(alignment: .firstTextBaseline, spacing: 14) {
                            Text(verbatim: String(format: "%02d", i + 1))
                                .font(.atlas(.caps, 11)).foregroundStyle(Palette.inkGhost)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(Markdown.rich(row.takeaway))
                                    .font(.atlas(.serif, 17))
                                    .foregroundStyle(Palette.ink)
                                    .fixedSize(horizontal: false, vertical: true)
                                if let flag = row.flag { Kicker(flag, tint: Palette.inkFaint, size: 9.5) }
                            }
                        }
                        .padding(.vertical, 13)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .overlay(alignment: .bottom) { Rectangle().fill(Palette.hairline).frame(height: 1) }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 28)
                .padding(.bottom, 24)
            }
            Dock {
                if model.knewAll {
                    CTAButton("Você já sabia cada seção — prove no \(model.proofLabel) →") { model.knowIt() }
                }
                if let next = model.nextLabel {
                    if model.knewAll {
                        GhostButton("Começar \(next) →") { model.begin() }
                    } else {
                        CTAButton("Começar \(next) →", tint: session.handOffTint) { model.begin() }
                    }
                    GhostButton("Voltar ao mapa") { navigator.pop() }
                } else {
                    CTAButton("Pronto — voltar ao mapa →", tint: session.handOffTint) { model.begin() }
                }
            }
        }
    }

    // MARK: - The dock

    private func dock(_ model: ConsumeViewModel) -> some View {
        Dock {
            if model.chunk?.settled == false {
                CTAButton("Escrevendo esta seção…", tint: Palette.inkGhost) {}
                    .disabled(true)
            } else if let next = model.next {
                CTAButton("Continuar · \(next.kicker)") { model.advance() }
                    .disabled(!model.checkDone)
            } else if model.writing {
                CTAButton("Escrevendo a próxima seção…", tint: Palette.inkGhost) {}
                    .disabled(true)
            } else if let next = model.nextLabel {
                CTAButton("Concluir · começar \(next) →") { model.finish() }
                    .disabled(!model.checkDone)
            } else {
                CTAButton("Concluir a leitura →") { model.finish() }
                    .disabled(!model.checkDone)
            }
        }
    }
}
