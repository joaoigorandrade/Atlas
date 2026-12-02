import Navigation
import SwiftUI

/// "Consume" (screen 14) — the reading phase. One scroll, as on the web's
/// phone: sections unfold under each other as they are reached, never as a
/// wall. The deepest section's check gates its Continue, and the four lenses
/// open a model view over the prose rather than swapping it underneath the
/// learner.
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
                // The escape hatch, always open: nobody should have to read
                // past what they already know to prove they know it.
                if !model.recap {
                    Button { model.knowIt() } label: {
                        Text("Já sei isso →")
                            .font(.atlas(.caps, 13))
                            .foregroundStyle(Palette.inkMuted)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 5)
                            .overlay { RoundedRectangle(cornerRadius: 3).strokeBorder(Palette.rule, lineWidth: 1) }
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
        // A section unfolds, and the check's verdict lands under it.
        .animation(Motion.standard, value: model.index)
        .animation(Motion.standard, value: model.answer)
        .animation(Motion.standard, value: model.reachedEnd)
        .animation(Motion.standard, value: model.collapsed)
        // A right answer and a miss are different events, and the wrist is the
        // one place the learner reads them without looking.
        .sensoryFeedback(trigger: model.grade) { _, new in
            guard let new else { return nil }
            return new ? SensoryFeedback.success : SensoryFeedback.warning
        }
        .sheet(item: $model.lens) { request in
            ModelLensView(request: request, node: model.node) { model.lens = nil }
                .presentationDetents([.medium, .large])
                .drawer()
                .environment(store)
        }
    }

    private func reading(_ model: ConsumeViewModel) -> some View {
        ScrollViewReader { proxy in
            VStack(spacing: 0) {
                // Each revealed segment jumps straight to its section, instead
                // of scrolling back being the only way to it.
                HStack(spacing: 10) {
                    SegmentBar(model.rail, height: 3, value: model.railValue) { i in
                        guard i <= model.index, let id = model.chunks[safe: i]?.id else { return }
                        withAnimation(Motion.standard) { proxy.scrollTo(id, anchor: .top) }
                    }
                    if model.minutesLeft > 0 {
                        Text("~\(model.minutesLeft) min restantes")
                            .font(.atlas(.caps, 11))
                            .foregroundStyle(Palette.inkGhost)
                            .fixedSize()
                    }
                }
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 10)
                // The scroll clips against the rail, so without a gap the prose
                // is sheared off flush under it as it passes.
                .padding(.bottom, 8)

                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        // The reading opens on its question: the topic over the
                        // concept, as the web's phone reading does.
                        Kicker(verbatim: store.subject, size: 11)
                        Text(verbatim: model.node.label)
                            .font(.atlas(.display, 32))
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.top, 8)
                            .padding(.bottom, 26)

                        if model.chunks.isEmpty { firstSection(model) }

                        ForEach(model.visible) { chunk in
                            section(chunk, model, deepest: chunk.id == model.chunk?.id) { id in
                                // The section it opens lands below the fold: go to it.
                                Task {
                                    try? await Task.sleep(for: .milliseconds(60))
                                    withAnimation(Motion.standard) { proxy.scrollTo(id, anchor: .top) }
                                }
                            }
                            .id(chunk.id)
                        }

                        if model.incomplete { incomplete(model).padding(.bottom, 28) }
                        if model.simplifying { simplifying(model) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, Metrics.gutter)
                    .padding(.top, 22)
                    .padding(.bottom, 60)
                }
            }
        }
    }

    /// The very first open of a fresh node: the first section is still being
    /// written. A blank page reads as broken; its shape reads as in progress.
    @ViewBuilder
    private func firstSection(_ model: ConsumeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(verbatim: model.waitingCopy)
                .font(.atlas(.serif, model.message.isEmpty ? 13 : 15))
                .foregroundStyle(model.message.isEmpty ? Palette.inkGhost : Palette.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            if model.message.isEmpty {
                SkeletonLines()
            } else {
                // A pass that failed with nothing at all still gets a retry —
                // the back arrow was the whole affordance here.
                GhostButton("Tentar de novo") { Task { await model.load() } }
                    .disabled(model.writing)
            }
        }
    }

    // MARK: - One section

    @ViewBuilder
    private func section(_ chunk: ConsumeChunk, _ model: ConsumeViewModel, deepest: Bool,
                         scrollTo: @escaping (String) -> Void) -> some View {
        let pretesting = deepest && model.pretesting
        let folded = model.folded(chunk)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center, spacing: 11) {
                Kicker(verbatim: chunk.kicker, tint: NodeState.learning.color, size: 11)
                if store.readAloudOn, !folded, chunk.settled { speaker(chunk, model) }
                // Read-aloud used to fail in silence — a button that appeared
                // to do nothing.
                if store.readAloudOn, !folded, model.readingFailed(chunk) {
                    Kicker("Não deu para ler em voz alta", tint: Palette.dangerInk, size: 9.5)
                }
                Spacer(minLength: 12)
                if chunk.settled {
                    Button { model.toggleFold(chunk) } label: {
                        Text(folded ? "Mostrar seção completa →" : "Pular — já sei isso")
                            .font(.atlas(.serif, 13))
                            .foregroundStyle(Palette.inkFaint)
                            .frame(minHeight: Metrics.tap)
                    }
                    .pressable()
                }
            }
            if !pretesting, let note = model.pretestNote(chunk) {
                let missed = model.guessMissed(chunk.id)
                Kicker(note, tint: missed ? NodeState.shaky.color : NodeState.learning.color, size: 9.5)
                    .padding(.top, 6)
                if model.confidentMiss(chunk) {
                    Text("Você estava muito seguro. Um erro com certeza é o que mais fixa quando você lê a correção.")
                        .font(.atlas(.serif, 14.5))
                        .foregroundStyle(Palette.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 4)
                }
            }
            // The section's check comes first (W3.3); the prose waits behind it.
            if pretesting, let check = chunk.check {
                SectionCheck(check: check, id: chunk.id, model: model).padding(.top, 14)
            } else if folded {
                // Folded to its takeaway — the learner had it, or skipped it.
                Text(Markdown.rich(chunk.takeaway))
                    .font(.atlas(.serif, 16.5))
                    .foregroundStyle(Palette.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.leading, 14)
                    .overlay(alignment: .leading) { Rectangle().fill(Palette.hairlineStrong).frame(width: 3) }
                    .padding(.top, 12)
                if deepest { endMark(model) }
            } else {
                material(chunk, model, deepest: deepest)
            }
            closing(chunk, model, deepest: deepest, pretesting: pretesting, scrollTo: scrollTo)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, 40)
        // Prose read while it was still being written is never pretested.
        .task(id: chunk.settled) { if !chunk.settled { model.sawWriting(chunk.id) } }
    }

    /// The section itself — terms, prose, example, takeaway, the ask, the
    /// lenses, and its figure, stacked as the web stacks them on a phone.
    @ViewBuilder
    private func material(_ chunk: ConsumeChunk, _ model: ConsumeViewModel, deepest: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if !chunk.terms.isEmpty { terms(chunk, model).padding(.top, 12) }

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

            if let example = chunk.example { worked(example, settled: chunk.settled).padding(.top, 22) }

            // Nothing past the prose exists on a section still being written.
            if chunk.settled {
                VStack(alignment: .leading, spacing: 6) {
                    Kicker("Ideia central", tint: Palette.accent, size: 9.5)
                    Text(Markdown.rich(chunk.takeaway))
                        .font(.atlas(.serif, 16.5))
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 13)
                .frame(maxWidth: .infinity, alignment: .leading)
                .boxed(Palette.accentBg, border: Palette.accent.opacity(0.18), radius: 3)
                .padding(.top, 22)
                if deepest { endMark(model) }

                // Where to go next on this — named as what it is, never as a
                // citation of the prose above.
                VStack(alignment: .leading, spacing: 0) {
                    if let cite = chunk.cite {
                        Text("para ler depois · \(cite)")
                            .font(.atlas(.serif, 12))
                            .foregroundStyle(Palette.inkFaint)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Button { model.openPassage(chunk) } label: {
                        Text("Perguntar sobre esta seção →")
                            .font(.atlas(.serif, 13.5))
                            .foregroundStyle(Palette.accent)
                            .frame(minHeight: Metrics.tap)
                    }
                    .pressable()
                }
                .padding(.top, 10)

                lenses(chunk, model)

                if let ask = model.passage, ask.chunkId == chunk.id {
                    passage(ask, chunk, model).padding(.top, 18).transition(.opacity)
                }
            }

            if let figure = chunk.figure {
                FigureView(figure, caption: chunk.diagram).padding(.top, 24)
            }
        }
    }

    /// A section's pre-taught terms: one pill each, its definition inline.
    private func terms(_ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        let open = chunk.terms.first { "\(chunk.id):\($0.t)" == model.openTerm }
        return VStack(alignment: .leading, spacing: 7) {
            Flow(spacing: 10) {
                ForEach(chunk.terms, id: \.t) { term in
                    let key = "\(chunk.id):\(term.t)"
                    Button { model.toggleTerm(key) } label: {
                        HStack(spacing: 7) {
                            Kicker("termo", tint: Palette.amberInk, size: 9)
                            Text(Markdown.rich(term.t))
                                .font(.atlas(.serif, 13.5))
                                .foregroundStyle(Palette.inkSoft)
                        }
                        .padding(.horizontal, 11)
                        .padding(.vertical, 5)
                        .background(Palette.chipBg, in: .capsule)
                        .overlay { Capsule().strokeBorder(Palette.hairlineStrong, lineWidth: 1) }
                        .frame(minHeight: Metrics.tap)
                        .contentShape(.rect)
                    }
                    .pressable()
                    .accessibilityAddTraits(model.openTerm == key ? .isSelected : [])
                }
            }
            if let open {
                Text(Markdown.rich(open.d))
                    .font(.atlas(.serif, 14))
                    .lineSpacing(3)
                    .foregroundStyle(Palette.inkSoft)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .boxed(Palette.amberBg, border: Palette.amberInk.opacity(0.2), radius: 3)
                    .transition(.opacity)
            }
        }
    }

    /// The worked example that follows the prose (`WorkedExample`).
    private func worked(_ example: ConsumeExample, settled: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Kicker("Exemplo resolvido", tint: NodeState.learning.color, size: 9.5)
            Text(Markdown.rich(example.title))
                .font(.atlas(.serif, 15))
                .foregroundStyle(Palette.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8)
            if settled { ExampleImage(example: example).padding(.top, 12) }
            ForEach(Array(example.steps.enumerated()), id: \.offset) { step, text in
                HStack(alignment: .firstTextBaseline, spacing: 11) {
                    Text(verbatim: String(format: "%02d", step + 1))
                        .font(.atlas(.caps, 11)).foregroundStyle(Palette.inkGhost)
                    Text(Markdown.rich(text))
                        .font(.atlas(.serif, 15.5))
                        .lineSpacing(4)
                        .foregroundStyle(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.top, 10)
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .boxed(Palette.cardAlt, border: Palette.hairline, radius: 3)
        .overlay(alignment: .leading) {
            UnevenRoundedRectangle(topLeadingRadius: 3, bottomLeadingRadius: 3)
                .fill(NodeState.learning.color).frame(width: 3)
        }
    }

    /// The four lenses. Each opens a model view over this section; the one last
    /// opened stays marked, and on a section with none the learned default is
    /// suggested — said, so a marked chip never looks like a glitch.
    private func lenses(_ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        let mark = model.lensMark(chunk)
        return Flow(spacing: 8) {
            ForEach(AltKey.allCases) { key in
                let used = mark.used == key
                let lit = used || mark.suggested == key
                Button { model.open(key, over: chunk) } label: {
                    Text(key.label)
                        .font(.atlas(.caps, 13))
                        .foregroundStyle(lit ? Palette.accent : Palette.inkMuted)
                        .padding(.horizontal, 12)
                        .frame(minHeight: Metrics.tap)
                        .boxed(used ? Palette.accentBg : Palette.card,
                               border: lit ? Palette.accent : Palette.hairlineStrong, radius: 3)
                }
                .pressable()
            }
            if mark.suggested != nil {
                Kicker("seu padrão", tint: Palette.inkGhost, size: 9.5)
                    .frame(minHeight: Metrics.tap)
            }
        }
    }

    private func speaker(_ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        let speaking = model.speaking(chunk)
        return Button { model.toggleReading(chunk) } label: {
            Image(systemName: speaking ? "speaker.wave.2.fill" : "speaker.wave.2")
                .font(.system(size: 15))
                .foregroundStyle(speaking ? Palette.accent : Palette.inkMuted)
                .contentTransition(.symbolEffect(.replace))
                .symbolEffect(.variableColor.iterative, isActive: speaking)
                .frame(width: Metrics.tap, height: Metrics.tap)
        }
        .pressable()
        .animation(Motion.snap, value: speaking)
        .accessibilityLabel(speaking ? Text("Pausar a leitura") : Text("Ouvir esta seção"))
        .opacity(model.loadingVoice(chunk) ? 0.4 : 1)
    }

    /// The check appears once the end of the section has been on screen — a
    /// gate answerable without scrolling past the prose no longer implies
    /// reading. Watched on a mark, not on the takeaway: at accessibility sizes
    /// a takeaway taller than the screen never showed enough of itself.
    private func endMark(_ model: ConsumeViewModel) -> some View {
        Color.clear.frame(height: 1).onScrollVisibilityChange { if $0 { model.reachEnd() } }
    }

    /// The section's receipt, the way onward from the deepest one, and its
    /// printer's flower.
    @ViewBuilder
    private func closing(_ chunk: ConsumeChunk, _ model: ConsumeViewModel, deepest: Bool,
                         pretesting: Bool, scrollTo: @escaping (String) -> Void) -> some View {
        if !pretesting, let check = chunk.check, model.answers[chunk.id] != nil || (deepest && model.reachedEnd) {
            SectionCheck(check: check, id: chunk.id, model: model)
                .padding(.top, 30)
                .transition(.opacity.combined(with: .move(edge: .bottom)))
        }
        // Continue / finish — on the deepest section, once its check is
        // answered (sections cached before checks carry none).
        if deepest, !chunk.settled || model.checkDone {
            Group {
                if let next = model.next, model.checkDone {
                    GhostButton("Continuar · \(next.name) ↓") {
                        model.advance()
                        scrollTo(next.id)
                    }
                } else if model.atLast, model.checkDone {
                    if let next = model.nextLabel {
                        CTAButton("Concluir · começar \(next) →") { model.finish() }
                    } else {
                        CTAButton("Concluir a leitura →") { model.finish() }
                    }
                } else if model.writing {
                    // Caught up to the writer — the next section is still
                    // being generated.
                    HStack(spacing: 8) {
                        AtlasPulse(size: 14)
                        Text("Escrevendo a próxima seção…")
                            .font(.atlas(.serif, 13).italic())
                            .foregroundStyle(Palette.inkFaint)
                    }
                }
            }
            .padding(.top, 30)
        }
        if chunk.settled {
            HStack(spacing: 12) {
                Rectangle().fill(Palette.ink.opacity(0.2)).frame(height: 1)
                Text(verbatim: "❦").font(.atlas(.display, 18)).foregroundStyle(Palette.ink.opacity(0.55))
                Rectangle().fill(Palette.ink.opacity(0.2)).frame(height: 1)
            }
            .padding(.top, 40)
            .accessibilityHidden(true)
        }
    }

    /// "Ask about this" — `PassagePanel`, on the keyboard path (the whole section).
    private func passage(_ ask: PassageAsk, _ chunk: ConsumeChunk, _ model: ConsumeViewModel) -> some View {
        @Bindable var model = model
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Kicker("Sobre esta seção", tint: Palette.accent, size: 9.5)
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
                    Text(Markdown.rich(ask.question)).font(.atlas(.serif, 14)).foregroundStyle(Palette.inkMuted)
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

    /// The stream died after some sections had landed. Everything above is
    /// real and readable; this says the rest isn't coming.
    private func incomplete(_ model: ConsumeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("O resto desta leitura não chegou — o que está acima está completo.")
                .font(.atlas(.serif, 15))
                .lineSpacing(3)
                .foregroundStyle(Palette.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            GhostButton("Buscar o resto") { Task { await model.load() } }
                .disabled(model.writing)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .boxed(Palette.card, border: Palette.amberInk.opacity(0.3), radius: Metrics.cardRadius)
    }

    /// Leaning on "simpler" — a missing prerequisite, flagged, with the way to it.
    private func simplifying(_ model: ConsumeViewModel) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Simplificando bastante?")
                    .font(.atlas(.serif, 19))
                    .foregroundStyle(Palette.ink)
                Text("Recorrer repetidamente à versão mais simples geralmente indica que um conceito anterior está instável.")
                    .font(.atlas(.serif, 14))
                    .foregroundStyle(Palette.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Button {
                let prereq = model.weakestPrereq
                model.stopReadAloud()
                navigator.pop()
                if let prereq { navigator.navigate(to: .session(prereq, phase: nil)) }
            } label: {
                Text("Revisar pré-requisito →")
                    .font(.atlas(.serif, 14).weight(.semibold))
                    .foregroundStyle(Palette.amberInk)
                    .padding(.horizontal, 18)
                    .frame(minHeight: Metrics.tap)
                    .boxed(Palette.card, border: Palette.amberInk.opacity(0.4), radius: 3)
            }
            .pressable()
        }
        .padding(.horizontal, 22)
        .padding(.vertical, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .boxed(Palette.amberBg, border: Palette.amberInk.opacity(0.28), radius: 3)
        .transition(.opacity)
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
                    Flow(spacing: 16) {
                        Text("\(model.sectionsRead) seções lidas")
                        Text("~\(model.readMinutes) min")
                        if !model.termLabels.isEmpty { Text("\(model.termLabels.count) termos vistos") }
                    }
                    .font(.atlas(.caps, 11))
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

                    if !model.termLabels.isEmpty {
                        Kicker("Termos que você abriu", size: 10).padding(.top, 30)
                        Flow(spacing: 8) {
                            ForEach(model.termLabels, id: \.self) { Chip(verbatim: $0) }
                        }
                        .padding(.top, 12)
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
}
