import SwiftUI

/// A concept's mark at field-card size (`NodeSeal.tsx`): a disc in its mastery
/// colour, a glyph for what kind of thing it is, and around it one ring
/// segment per phase of its plan, filled for each phase finished. A gap has no
/// ladder of its own, so it gets a broken ring instead.
struct NodeSeal: View {
    let node: ConceptNode
    let state: NodeState
    let done: [Phase]
    var size: CGFloat = 50

    var body: some View {
        Canvas { context, _ in
            let c = size / 2, tint = state.color, unknown = state == .unknown
            let gap = state == .gap || node.gap == true
            let center = CGPoint(x: c, y: c)
            if gap {
                context.stroke(Path(ellipseIn: CGRect(x: 1.6, y: 1.6, width: size - 3.2, height: size - 3.2)),
                               with: .color(tint), style: .init(lineWidth: size * 0.06, dash: [3, 3]))
            } else {
                // `phaseArcs`: from twelve o'clock, clockwise, with a gap
                // between rungs so they read as steps, not a progress bar.
                let plan = node.plan, n = Double(plan.count)
                let span = 360 / max(n, 1), cut = n > 1 ? min(14, span * 0.28) : 0
                for (i, phase) in plan.enumerated() {
                    var arc = Path()
                    arc.addArc(center: center, radius: c - 1.6,
                               startAngle: .degrees(Double(i) * span + cut / 2 - 90),
                               endAngle: .degrees(Double(i + 1) * span - cut / 2 - 90), clockwise: false)
                    context.stroke(arc, with: .color(done.contains(phase) ? tint : Palette.hairlineStrong),
                                   style: .init(lineWidth: size * 0.08, lineCap: .round))
                }
            }
            let r = c - 5.2
            let disc = Path(ellipseIn: CGRect(x: c - r, y: c - r, width: r * 2, height: r * 2))
            context.fill(disc, with: .color(unknown ? Palette.card : tint))
            if unknown { context.stroke(disc, with: .color(Palette.inkGhost), style: .init(lineWidth: 1, dash: [2.5, 2])) }

            let g = r * 0.46, ink = GraphicsContext.Shading.color(unknown ? Palette.inkGhost : Palette.accentInk)
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: c + g * x, y: c + g * y) }
            var glyph = Path()
            if state == .mastered {
                glyph.addLines([p(-0.85, 0.05), p(-0.2, 0.65), p(0.9, -0.6)])
                context.stroke(glyph, with: ink, style: .init(lineWidth: size * 0.075, lineCap: .round, lineJoin: .round))
                return
            }
            // Fact a diamond, concept a point, procedure a pair of chevrons,
            // principle a star.
            switch node.kind ?? .concept {
            case .fact:
                glyph.addLines([p(0, -1), p(0.8, 0), p(0, 1), p(-0.8, 0)])
                glyph.closeSubpath()
                context.fill(glyph, with: ink)
            case .procedure:
                glyph.addLines([p(-0.85, -0.65), p(-0.15, 0), p(-0.85, 0.65)])
                glyph.move(to: p(0.05, -0.65)); glyph.addLine(to: p(0.75, 0)); glyph.addLine(to: p(0.05, 0.65))
                context.stroke(glyph, with: ink, style: .init(lineWidth: size * 0.06, lineCap: .round, lineJoin: .round))
            case .principle:
                for deg in [0.0, 60, 120] {
                    let dx = sin(deg * .pi / 180) * 0.9, dy = cos(deg * .pi / 180) * 0.9
                    glyph.move(to: p(-dx, -dy)); glyph.addLine(to: p(dx, dy))
                }
                context.stroke(glyph, with: ink, style: .init(lineWidth: size * 0.06, lineCap: .round))
            case .concept:
                context.fill(Path(ellipseIn: CGRect(x: c - g * 0.5, y: c - g * 0.5, width: g, height: g)), with: ink)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}
