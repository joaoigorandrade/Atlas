import SwiftUI

// The dashboard's printed pieces (`components/dashboard/*` on the web): the
// voyage behind the sheet, the frontier as a torn scrap, today's review as a
// standing deck, and the entrance every phone screen makes.

// MARK: - The entrance

/// `.at-stagger` — a block rises into place as the screen opens, each one a
/// beat after the last. Transform and opacity only, once.
struct SetIn: ViewModifier {
    let order: Int
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .opacity(shown || still ? 1 : 0)
            .offset(y: shown || still ? 0 : 12)
            .onAppear { withAnimation(Motion.enter.delay(Double(order) * 0.05)) { shown = true } }
    }
}

extension View {
    func setIn(_ order: Int) -> some View { modifier(SetIn(order: order)) }
}

// MARK: - The masthead's rose

/// The web's small `CompassRose` (Ornaments.tsx), still — the masthead's mark.
/// `Engravings.CompassRose` is the launch plate, drawn on a clock.
struct RoseMark: View {
    var size: CGFloat = 20
    var north: Color = Palette.accent
    var ink: Color = Palette.ink

    var body: some View {
        Canvas { context, canvas in
            context.translateBy(x: canvas.width / 2, y: canvas.height / 2)
            context.scaleBy(x: canvas.width / 20, y: canvas.height / 20)
            let ring = { (r: CGFloat) in Path(ellipseIn: CGRect(x: -r, y: -r, width: r * 2, height: r * 2)) }
            context.stroke(ring(9.2), with: .color(ink), lineWidth: 0.7)
            context.stroke(ring(7.6), with: .color(ink), style: StrokeStyle(lineWidth: 0.35, dash: [0.6, 0.9]))
            let tri = { (pts: [CGPoint]) in Path { $0.addLines(pts); $0.closeSubpath() } }
            let o = CGPoint.zero
            for (x, y) in [(4.6, -4.6), (4.6, 4.6), (-4.6, 4.6), (-4.6, -4.6)] {
                context.fill(tri([o, CGPoint(x: x, y: y), CGPoint(x: x / 4.2, y: y / 4.2)]), with: .color(ink.opacity(0.45)))
            }
            // Each cardinal point: a dark facet and a light one, as engraved.
            for (tip, side) in [(CGPoint(x: 0, y: -9), CGPoint(x: 1.8, y: 0)), (CGPoint(x: 9, y: 0), CGPoint(x: 0, y: 1.8)),
                                (CGPoint(x: 0, y: 9), CGPoint(x: -1.8, y: 0)), (CGPoint(x: -9, y: 0), CGPoint(x: 0, y: -1.8))] {
                context.fill(tri([tip, side, o]), with: .color(ink))
                let light = tri([tip, CGPoint(x: -side.x, y: -side.y), o])
                context.fill(light, with: .color(Palette.card))
                context.stroke(light, with: .color(ink), lineWidth: 0.3)
            }
            context.fill(tri([CGPoint(x: 0, y: -9), CGPoint(x: 1.8, y: 0), CGPoint(x: -1.8, y: 0)]), with: .color(north))
            context.fill(ring(0.9), with: .color(ink))
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// MARK: - The voyage

/// `Voyage.tsx`: a wind rose turning in the corner, an engraved sea drifting
/// along the foot, and now and then a ship. Each piece is drawn once and only
/// its transform moves — the web's Safari bargain, kept for the same reason.
struct Voyage: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var turning = false
    @State private var drifting = false

    private static let rose: CGFloat = 560
    /// One repeat of the sea; the drift moves exactly one, so it has no seam.
    private static let tile: CGFloat = 1200
    private static let seaHeight: CGFloat = 150

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                windRose
                    .rotationEffect(.degrees(turning ? 360 : 0))
                    .animation(.linear(duration: 480).repeatForever(autoreverses: false), value: turning)
                    // Its heart on the right edge, off the greeting.
                    .position(x: geo.size.width, y: Self.rose / 2 - 90)

                sea
                    .offset(x: drifting ? -Self.tile : 0)
                    .animation(.linear(duration: 160).repeatForever(autoreverses: false), value: drifting)
                    .frame(width: geo.size.width, height: Self.seaHeight, alignment: .leading)
                    .clipped()
                    .offset(y: geo.size.height - Self.seaHeight)

                if !still {
                    Ship()
                        .opacity(0.75)
                        .keyframeAnimator(initialValue: -120.0, repeating: true) { ship, x in
                            ship.offset(x: x)
                        } keyframes: { _ in
                            // Across in 63s, then out of sight for the rest of the 90.
                            LinearKeyframe(geo.size.width, duration: 63)
                            LinearKeyframe(geo.size.width, duration: 27)
                        }
                        .offset(y: geo.size.height - 74 - 64)
                }
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onAppear {
            guard !still else { return }
            // A repeat-forever transform each — 480s a turn, 160s a tile —
            // and nothing redrawn. Scoped with `.animation(_:value:)`, never
            // `withAnimation`: that caught the screen's first layout too, and
            // slid the masthead into place over eight minutes.
            turning = true
            drifting = true
        }
    }

    private var windRose: some View {
        ZStack {
            Canvas { context, size in
                let r = Self.rose / 2
                context.translateBy(x: r, y: r)
                for i in 0..<32 {
                    let a = Double(i) * .pi / 16
                    let main = i % 4 == 0
                    let line = Path { $0.move(to: .zero); $0.addLine(to: CGPoint(x: cos(a) * r, y: sin(a) * r)) }
                    context.stroke(line, with: .color(main ? Palette.hairlineStrong : Palette.hairline), lineWidth: main ? 0.9 : 0.6)
                }
                let ring = { (r: CGFloat) in Path(ellipseIn: CGRect(x: -r, y: -r, width: r * 2, height: r * 2)) }
                context.stroke(ring(r - 20), with: .color(Palette.hairlineStrong), lineWidth: 1)
                context.stroke(ring(r - 27), with: .color(Palette.hairline), style: StrokeStyle(lineWidth: 3, dash: [1, 5]))
            }
            RoseMark(size: 72, north: Palette.gilt, ink: Palette.inkGhost).opacity(0.5)
        }
        .frame(width: Self.rose, height: Self.rose)
        .opacity(0.8)
    }

    /// Three tiles of dashed swell with their isles. ponytail: the isles are
    /// ellipses, not the web's hand-drawn coasts — port the paths if they read
    /// too regular.
    private var sea: some View {
        Canvas { context, _ in
            let width = Self.tile * 3
            let dashes: [[CGFloat]] = [[30, 10], [18, 6], [44, 16], [22, 8], [36, 12], [14, 6]]
            for i in 0..<9 {
                let y = 66 + CGFloat(i) * 10
                let row = Path { $0.move(to: CGPoint(x: 0, y: y)); $0.addLine(to: CGPoint(x: width, y: y)) }
                context.stroke(row, with: .color(i < 2 ? Palette.hairline : Palette.hairlineStrong),
                               style: StrokeStyle(lineWidth: 0.8, dash: dashes[i % dashes.count], dashPhase: CGFloat(i) * 7))
            }
            let isles: [(x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat, peaks: [CGFloat])] = [
                (190, 104, 104, 34, [-20, -4]), (470, 126, 36, 22, []),
                (820, 100, 172, 30, [-34, -16, 10]), (1075, 118, 36, 22, []),
            ]
            for dx in [0, Self.tile, Self.tile * 2] {
                for isle in isles {
                    let cx = dx + isle.x
                    let land = CGRect(x: cx - isle.w / 2, y: isle.y - isle.h / 2, width: isle.w, height: isle.h)
                    context.stroke(Path(ellipseIn: land.insetBy(dx: -isle.w * 0.15, dy: -isle.h * 0.15)),
                                   with: .color(Palette.inkGhost), style: StrokeStyle(lineWidth: 0.5, dash: [3, 3]))
                    context.fill(Path(ellipseIn: land), with: .color(Palette.card))
                    context.stroke(Path(ellipseIn: land), with: .color(Palette.inkFaint), lineWidth: 0.8)
                    for p in isle.peaks {
                        let peak = Path { $0.addLines([CGPoint(x: cx + p, y: isle.y + 2), CGPoint(x: cx + p + 6, y: isle.y - 6),
                                                       CGPoint(x: cx + p + 12, y: isle.y + 2)]) }
                        context.stroke(peak, with: .color(Palette.inkGhost), lineWidth: 0.8)
                    }
                }
            }
        }
        .frame(width: Self.tile * 3, height: Self.seaHeight)
        .opacity(0.85)
    }
}

/// A two-masted ship in profile, bow to the right, its wake dashed behind.
private struct Ship: View {
    var body: some View {
        Canvas { context, _ in
            context.translateBy(x: 34, y: 0)
            let line = { (pts: [CGPoint]) in Path { $0.addLines(pts) } }
            let p = { (x: CGFloat, y: CGFloat) in CGPoint(x: x, y: y) }
            context.stroke(line([p(-32, 55), p(6, 55)]), with: .color(Palette.inkGhost), style: StrokeStyle(lineWidth: 0.8, dash: [4, 4]))
            context.stroke(line([p(40, 44), p(40, 5)]), with: .color(Palette.inkSoft), lineWidth: 1)
            context.stroke(line([p(57, 44), p(57, 13)]), with: .color(Palette.inkSoft), lineWidth: 1)
            context.fill(Path { $0.addLines([p(40, 5), p(51, 7.5), p(40, 10)]); $0.closeSubpath() }, with: .color(Palette.gilt))
            var sails = [Path { $0.addLines([p(57, 15), p(75, 43), p(59, 42)]); $0.closeSubpath() }]
            // A square sail: a bellied head and foot between two straight leeches.
            for (x0, x1, top, bottom, mid) in [(30.0, 50.0, 11.0, 24.0, 40.0), (28, 52, 27, 40, 40), (50, 64, 17, 28, 57)] as [(CGFloat, CGFloat, CGFloat, CGFloat, CGFloat)] {
                sails.append(Path {
                    $0.move(to: p(x0, top))
                    $0.addQuadCurve(to: p(x1, top), control: p(mid, top + 3))
                    $0.addLine(to: p(x1 - 1, bottom))
                    $0.addQuadCurve(to: p(x0 + 1, bottom), control: p(mid, bottom + 3))
                    $0.closeSubpath()
                })
            }
            for sail in sails {
                context.fill(sail, with: .color(Palette.card))
                context.stroke(sail, with: .color(Palette.inkSoft), lineWidth: 0.8)
            }
            let hull = Path { $0.addLines([p(8, 44), p(72, 44), p(63, 54), p(16, 54)]); $0.closeSubpath() }
            context.fill(hull, with: .color(Palette.card))
            context.stroke(hull, with: .color(Palette.inkSoft), lineWidth: 1)
            context.stroke(line([p(13, 48.5), p(67, 48.5)]), with: .color(Palette.inkGhost), lineWidth: 0.6)
            for (x, y, w) in [(4.0, 57.0, 10.0), (22, 58, 8), (60, 57, 14)] as [(CGFloat, CGFloat, CGFloat)] {
                context.stroke(line([p(x, y), p(x + w, y)]), with: .color(Palette.inkFaint), lineWidth: 0.7)
            }
        }
        .frame(width: 114, height: 64)
    }
}

// MARK: - The frontier, a torn scrap

/// `.at-scrap`'s tear, point for point: each vertex is a fraction of the side
/// plus a fixed offset, so the rag keeps its size at any width.
struct Tear: Shape {
    private static let points: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
        (0, 5, 0, 11), (0.035, 4.7, 0, 11.4), (0.077, 4.2, 0, 9.6), (0.141, 3.6, 0, 8.9), (0.226, 2.7, 0, 6.9),
        (0.27, 2.3, 0, 6.9), (0.313, 1.9, 0, 5.4), (0.364, 1.4, 0, 5.7), (0.455, 0.5, 0, 2.8), (0.5, 0, 0, 2),
        (0.534, -2.3, 0, 2.4), (0.632, -9, 0, 1.5), (0.693, -13.1, 0, 2.1), (0.739, -16.3, 0, 1), (0.795, -20.1, 0, 2),
        (0.853, -24, 0, 0.6), (0.953, -30.8, 0, 0.7), (1, -34, 0, 0), (1, -26, 0, 9.6), (1, -14.2, 0, 17.4),
        (1, -11.2, 0, 21), (1, -2, 0, 28), (1, -4.8, 0.052, 25.6), (1, -3.2, 0.101, 23.3), (1, -4.4, 0.128, 22),
        (1, -4, 0.173, 19.9), (1, -6, 0.201, 18.6), (1, -4.6, 0.222, 17.6), (1, -5.7, 0.255, 16.1), (1, -5.4, 0.287, 14.6),
        (1, -8.2, 0.323, 12.9), (1, -6.3, 0.368, 10.8), (1, -8.9, 0.422, 8.3), (1, -7.6, 0.481, 5.6), (1, -9.6, 0.54, 2.8),
        (1, -9, 0.6, 0), (1, -10.2, 0.652, -0.9), (1, -9.9, 0.694, -1.7), (1, -11.3, 0.75, -2.6), (1, -10.7, 0.775, -3.1),
        (1, -12.3, 0.809, -3.7), (1, -11.6, 0.857, -4.5), (1, -14.2, 0.892, -5.1), (1, -12.4, 0.939, -5.9),
        (1, -14.3, 0.978, -6.6), (1, -13, 1, -7), (0.917, -11.2, 1, -7.9), (0.867, -10.1, 1, -5.7), (0.812, -8.9, 1, -5.8),
        (0.74, -7.4, 1, -4.4), (0.667, -5.8, 1, -5.4), (0.634, -5.1, 1, -3.3), (0.596, -4.2, 1, -3.3), (0.556, -3.4, 1, -2.6),
        (0.477, -1.7, 1, -2.5), (0.4, 0, 1, -1), (0.352, 1.1, 1, -2), (0.314, 1.9, 1, -1.6), (0.27, 2.9, 1, -2.8),
        (0.17, 5.2, 1, -2.7), (0.131, 6, 1, -4), (0.05, 7.9, 1, -3.6), (0, 9, 1, -4), (0, 8.3, 0.943, -3.5),
        (0, 6.5, 0.868, -2.9), (0, 6.5, 0.818, -2.5), (0, 4.5, 0.762, -2), (0, 4.3, 0.694, -1.4), (0, 2.3, 0.641, -1),
        (0, 1.7, 0.573, -0.4), (0, 0, 0.52, 0), (0, 1.3, 0.47, 1.1), (0, 1.5, 0.365, 3.3), (0, 2.4, 0.318, 4.3),
        (0, 2.6, 0.248, 5.8), (0, 3.9, 0.2, 6.8), (0, 3.7, 0.132, 8.2), (0, 4.6, 0.071, 9.5),
    ]

    func path(in rect: CGRect) -> Path {
        Path { path in
            path.addLines(Self.points.map { CGPoint(x: rect.minX + $0.0 * rect.width + $0.1, y: rect.minY + $0.2 * rect.height + $0.3) })
            path.closeSubpath()
        }
    }
}

/// A scrap torn from the atlas and pinned at the top (`HeroCard`): its shadow,
/// a paler rim along the ripped edges, the sheet, and the pin. It drops in
/// once and hangs a little crooked; the web's idle sway is left out here.
struct Scrap<Content: View>: View {
    let pin: Color
    @ViewBuilder let content: Content
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var pinned = false

    var body: some View {
        content
            .background(Palette.card)
            .clipShape(Tear())
            // ponytail: the fibres' paper (`card` 62% toward #fff7e6) has no
            // token; mixed here until `lib/theme.ts` names one.
            .background { Tear().fill(Palette.card.mix(with: Color(red: 1, green: 0.97, blue: 0.9), by: 0.38)).offset(x: 1.5, y: -1.5) }
            .background { Tear().fill(Palette.shade(0.2)).offset(x: 1, y: 3) }
            .overlay(alignment: .top) {
                Circle().fill(pin).frame(width: 9, height: 9)
                    .shadow(color: pin.opacity(0.6), radius: 4)
                    .padding(.top, 5)
            }
            .rotationEffect(.degrees(pinned || still ? -1.6 : -7), anchor: .top)
            .offset(y: pinned || still ? 0 : -28)
            .opacity(pinned || still ? 1 : 0)
            .onAppear { withAnimation(Motion.spring) { pinned = true } }
    }
}

/// A map's mastery as the web's bar: verdigris on the darker card, rounded.
struct MasteryBar: View {
    let pct: Int
    var height: CGFloat = 4

    var body: some View {
        Capsule().fill(Palette.cardAlt).frame(height: height)
            .overlay(alignment: .leading) {
                GeometryReader { geo in
                    Capsule().fill(Palette.accent).frame(width: geo.size.width * CGFloat(min(max(pct, 0), 100)) / 100)
                }
            }
            .accessibilityHidden(true)
    }
}

/// The web's `Button variant="quiet"`: an italic line of text, for the way out.
struct QuietButton: View {
    let title: LocalizedStringKey
    let action: () -> Void
    @Environment(\.isEnabled) private var enabled

    init(_ title: LocalizedStringKey, action: @escaping () -> Void) {
        self.title = title
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Text(title).font(.atlas(.display, 15)).italic().foregroundStyle(Palette.inkMuted)
                .frame(minHeight: Metrics.tap)
                .contentShape(.rect)
        }
        .pressable()
        .opacity(enabled ? 1 : 0.5)
    }
}

// MARK: - Today's review, a standing deck

/// `ReviewDeck`: the face — label, the count large, what it counts, the call
/// to action — with one card back peeking out behind it for each card due,
/// up to six. The backs hold still; the web's breathing is left out. With no
/// label it is the continent screen's `mini` deck: just the count, smaller.
struct ReviewDeck: View {
    let cards: Int
    var label: LocalizedStringKey?
    var caption = ""
    var cta: LocalizedStringKey?

    private var mini: Bool { label == nil }
    private var step: CGFloat { mini ? 3 : 4 }
    private var radius: CGFloat { mini ? 7 : 10 }
    private var backs: Int { min(cards, 6) }

    var body: some View {
        let pile = CGFloat(backs) * step
        VStack(spacing: 6) {
            if let label { Kicker(label, tint: Palette.accent, size: 9).multilineTextAlignment(.center) }
            VStack(spacing: 4) {
                Text(verbatim: cards > 99 ? "99+" : cards > 0 ? "\(cards)" : "✓")
                    .font(.atlas(.display, mini ? 28 : 40))
                    .contentTransition(.numericText())
                Text(verbatim: "✦").font(.system(size: 10))
            }
            .foregroundStyle(Palette.accent)
            .frame(maxHeight: .infinity)
            if let cta {
                Text(verbatim: caption).font(.atlas(.serif, 12.5)).foregroundStyle(Palette.inkMuted)
                    .multilineTextAlignment(.center)
                Text(cta).font(.atlas(.serif, 13, weight: .semibold)).foregroundStyle(Palette.accent)
            }
        }
        .padding(.horizontal, mini ? 6 : 8)
        .padding(.vertical, mini ? 6 : 10)
        .frame(width: mini ? 58 : 112)
        .frame(minHeight: mini ? 80 : 150)
        .background(Palette.card, in: .rect(cornerRadius: radius))
        .overlay { RoundedRectangle(cornerRadius: radius).strokeBorder(Palette.accent.opacity(0.6), lineWidth: 1) }
        .shadow(color: .black.opacity(0.28), radius: 9, y: 6)
        .background {
            ZStack {
                ForEach(0..<backs, id: \.self) { i in
                    let d = CGFloat(backs - i)
                    CardBack(radius: radius)
                        .rotationEffect(.degrees(Double(Int(d) % 2 == 1 ? 1 : -1) * Double(d) * 0.6))
                        .offset(x: d * step, y: d * step)
                        .transition(.offset(x: 0, y: -48).combined(with: .opacity))
                }
            }
        }
        .padding(.trailing, pile)
        .padding(.bottom, pile)
        .animation(Motion.enter, value: backs)
    }
}

/// One card back: the deck's diagonal hatching inside a verdigris edge.
private struct CardBack: View {
    let radius: CGFloat
    var body: some View {
        Canvas { context, size in
            var hatch = Path()
            for x in stride(from: -size.height, through: size.width, by: 7) {
                hatch.move(to: CGPoint(x: x, y: size.height))
                hatch.addLine(to: CGPoint(x: x + size.height, y: 0))
            }
            context.stroke(hatch, with: .color(Palette.accent.opacity(0.14)), lineWidth: 2)
        }
        .background(Palette.cardAlt)
        .clipShape(.rect(cornerRadius: radius))
        .overlay { RoundedRectangle(cornerRadius: radius).strokeBorder(Palette.accent.opacity(0.55), lineWidth: 1) }
    }
}
