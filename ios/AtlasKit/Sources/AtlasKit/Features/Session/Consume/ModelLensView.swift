import SwiftUI

/// The lens sheet (`ModelView`): which lens, over which section, then its
/// beats revealed one at a time on a rail, and a foot that counts them, skips
/// ahead, and leads back to the section. It owns nothing but its own beats —
/// the section it is about travels in as a `LensRequest`.
struct ModelLensView: View {
    let request: LensRequest
    let node: ConceptNode
    /// Back to the section — the reading's own model clears the lens.
    let dismiss: () -> Void
    @Environment(AtlasStore.self) private var store
    @State private var model: ModelLensViewModel?

    var body: some View {
        VStack(spacing: 0) {
            header
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        if let model { beats(model) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, Metrics.gutter)
                    .padding(.vertical, 20)
                }
                // The newest beat is the one being read: keep it in view.
                .onChange(of: model?.shown) { _, shown in
                    guard let shown, shown > 0 else { return }
                    withAnimation(Motion.standard) { proxy.scrollTo(shown - 1, anchor: .bottom) }
                }
            }
            if let model { foot(model) }
        }
        .background(Palette.card)
        .task {
            let model = model ?? ModelLensViewModel(store: store, node: node, request: request)
            self.model = model
            await model.load()
        }
        // The cascade: one beat, then the next, while any are held back.
        .task(id: [model?.revealed ?? 0, model?.beats.count ?? 0]) {
            guard let model, model.revealed < model.beats.count else { return }
            try? await Task.sleep(for: ModelLensViewModel.beat)
            if !Task.isCancelled { model.revealNext() }
        }
    }

    private var header: some View {
        HStack(alignment: .top, spacing: 16) {
            VStack(alignment: .leading, spacing: 0) {
                Kicker("Visão do modelo · \(request.chunk.name)", tint: NodeState.learning.color, size: 9.5)
                Text(request.lens.label)
                    .font(.atlas(.serif, 24))
                    .foregroundStyle(Palette.ink)
                    .padding(.top, 7)
                // What the lens promises, on screen before the first beat is:
                // this sheet is opened by someone who is stuck.
                Text(request.lens.note)
                    .font(.atlas(.serif, 13.5))
                    .foregroundStyle(Palette.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 5)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button { dismiss() } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(Palette.inkMuted)
                    .frame(width: 30, height: 30)
                    .background(Palette.paper, in: .circle)
                    .overlay { Circle().strokeBorder(Palette.hairlineStrong, lineWidth: 1) }
                    .frame(width: Metrics.tap, height: Metrics.tap)
            }
            .pressable()
            .accessibilityLabel("Fechar")
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.top, 22)
        .padding(.bottom, 14)
        .overlay(alignment: .bottom) { Rectangle().fill(Palette.hairline).frame(height: 1) }
    }

    @ViewBuilder
    private func beats(_ model: ModelLensViewModel) -> some View {
        let beats = model.beats
        if beats.isEmpty, !model.streaming {
            Text(verbatim: model.message.isEmpty
                 ? String(localized: "Esta visão voltou vazia — feche e tente outra lente.") : model.message)
                .font(.atlas(.serif, 14.5))
                .foregroundStyle(Palette.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        } else if beats.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                Text("Abrindo esta visão…")
                    .font(.atlas(.caps, 11))
                    .foregroundStyle(Palette.inkGhost)
                SkeletonLines([[0.45, 0.92, 0.84]])
            }
        } else {
            ForEach(Array(beats.prefix(model.shown).enumerated()), id: \.offset) { i, beat in
                HStack(alignment: .top, spacing: 14) {
                    // A dot per beat, the thread between them drawn only as far
                    // as the walkthrough has actually got.
                    VStack(spacing: 0) {
                        Circle().fill(NodeState.learning.color).frame(width: 9, height: 9).padding(.top, 6)
                        if i < model.shown - 1 {
                            Rectangle().fill(NodeState.learning.color.opacity(0.32)).frame(width: 1)
                        }
                    }
                    .frame(width: 10)
                    VStack(alignment: .leading, spacing: 6) {
                        Kicker(verbatim: Markdown.plain(beat.label), size: 10)
                        // A beat is written label-first, so its prose arrives a
                        // moment after its heading.
                        if !beat.text.isEmpty {
                            Text(Markdown.rich(beat.text))
                                .font(.atlas(.serif, 17))
                                .lineSpacing(5)
                                .foregroundStyle(Palette.ink)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .padding(.bottom, i == model.shown - 1 ? 0 : 18)
                }
                .id(i)
                .transition(.opacity.combined(with: .move(edge: .bottom)))
            }
            // Caught up to the writer.
            if model.streaming, model.shown >= beats.count {
                Text("ainda sendo escrito…")
                    .font(.atlas(.caps, 11))
                    .foregroundStyle(Palette.inkGhost)
                    .padding(.top, 18)
                    .padding(.leading, 24)
            }
        }
    }

    /// The count, the skip, and the way back to the reading.
    private func foot(_ model: ModelLensViewModel) -> some View {
        HStack(spacing: 12) {
            if !model.beats.isEmpty {
                Text("Passo \(model.shown) de \(model.beats.count)")
                    .font(.atlas(.caps, 11))
                    .foregroundStyle(Palette.inkFaint)
            }
            Spacer(minLength: 0)
            if model.shown < model.beats.count {
                Button { model.revealAll() } label: {
                    Text("Mostrar tudo").font(.atlas(.serif, 13)).foregroundStyle(Palette.inkMuted)
                        .frame(minHeight: Metrics.tap)
                }
                .pressable()
                Button { model.revealNext() } label: {
                    Text("Próximo passo ↓")
                        .font(.atlas(.serif, 13.5))
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14)
                        .frame(minHeight: Metrics.tap)
                        .boxed(Palette.card, border: Palette.hairlineStrong, radius: 3)
                }
                .pressable()
            }
            if model.done {
                Button { dismiss() } label: {
                    Text("← Voltar à seção")
                        .font(.atlas(.caps, 13))
                        .foregroundStyle(Palette.accentInk)
                        .padding(.horizontal, 15)
                        .frame(minHeight: Metrics.tap)
                        .background(Palette.accent, in: .rect(cornerRadius: 3))
                }
                .pressable()
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.vertical, 6)
        .background(Palette.cardAlt)
        .overlay(alignment: .top) { Rectangle().fill(Palette.hairline).frame(height: 1) }
    }
}
