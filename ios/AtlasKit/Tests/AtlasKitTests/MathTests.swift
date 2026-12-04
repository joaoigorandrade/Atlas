import Foundation
import Testing
@testable import AtlasKit

/// Formulas arrive as LaTeX (`\(…\)`, `\[…\]`); the app shows and speaks their
/// Unicode reading. The cases are `web/tests/math.test.ts`'s — the two ports
/// must agree, or the voice on one platform reads what the other doesn't show.
@Suite("math")
struct MathTests {
    @Test("LaTeX reads as Unicode, the same as on the web", arguments: [
        (#"\frac{dr}{dt} = a\,p^{2}"#, "dr/dt = a p²"),
        (#"\sum_{i=1}^{n} x_i^2 \le \sqrt{\alpha + \beta}"#, "∑ᵢ₌₁ⁿ xᵢ² ≤ √(α + β)"),
        (#"\begin{pmatrix} a & b \\ c & d \end{pmatrix}"#, "[a b; c d]"),
        (#"\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}"#, "∫₀^∞ e^(-x²) dx = √π/2"),
        (#"\mathbb{R}^n \to \mathbb{R}^m"#, "ℝⁿ → ℝᵐ"),
        (#"P(A \mid B) = \frac{P(B \mid A) P(A)}{P(B)}"#, "P(A | B) = (P(B | A) P(A))/P(B)"),
        (#"\nabla \cdot \vec{E} = \frac{\rho}{\varepsilon_0}"#, "∇ · E⃗ = ρ/ε₀"),
        (#"x_{\text{max}}"#, "xₘₐₓ"),
        (#"\left( \frac{a}{b} \right)^{k+1}"#, "( a/b )ᵏ⁺¹"),
        (#"\sqrt[3]{x}"#, "³√x"),
        (#"\unknowncmd{q}"#, "unknowncmdq"),
        (#"\frac{a}{"#, "a/"),
    ])
    func reads(tex: String, want: String) {
        #expect(TexUnicode.read(tex) == want)
    }

    @Test("a formula in prose is shown and spoken as its reading")
    func inProse() {
        #expect(Markdown.plain(#"So \(\frac{dr}{dt} = a p^{2}\) holds."#) == "So dr/dt = a p² holds.")
        #expect(Markdown.plain(#"Area: \[\pi r^2\]"#) == "Area: π r²")
    }

    @Test("subscripts and stars inside a formula are not emphasis")
    func notEmphasis() {
        #expect(Markdown.plain(#"see \(a*b*c + x_i\) and *this*"#) == "see a*b*c + xᵢ and this")
    }

    @Test("currency is prose, not math")
    func currency() {
        let money = "It costs $5 and $10, or $3.50 each."
        #expect(Markdown.plain(money) == money)
    }
}
