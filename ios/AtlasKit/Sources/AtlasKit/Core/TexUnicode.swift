import Foundation

/// LaTeX as readable Unicode: `\frac{dr}{dt} = a\,p^{2}` → `dr/dt = a p²`.
///
/// The model writes its formulas in LaTeX between `\(…\)` and `\[…\]` (the
/// web typesets them with temml). The app reads them instead: a line-for-line
/// port of `web/lib/texUnicode.ts`, whose cases in `web/tests/math.test.ts` are
/// the spec for both — change one, change the other. A forgiving walk that
/// never throws: an unknown command prints its own name, an unclosed brace
/// just ends the group.
enum TexUnicode {
    /// A LaTeX formula as plain Unicode text.
    static func read(_ tex: String) -> String {
        var walker = Walker(tex)
        return walker.run()
            .replacingOccurrences(of: "[ \\t]{2,}", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// `x` with every character raised (or lowered); `^(…)` when one can't be.
    static func script(_ body: String, _ table: [Character: String], _ mark: String) -> String {
        let chars = body.filter { !$0.isWhitespace }
        if !chars.isEmpty, chars.allSatisfy({ table[$0] != nil }) {
            return chars.map { table[$0]! }.joined()
        }
        if chars.count == 1 { return mark + body }
        return "\(mark)(\(body.trimmingCharacters(in: .whitespacesAndNewlines)))"
    }

    /// A fraction's part, bracketed when it is more than one term.
    static func part(_ s: String) -> String {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        let compound = t.contains { $0.isWhitespace || "+-−=/,·×<>≤≥".contains($0) }
        let wrapped = t.count >= 2 && t.hasPrefix("(") && t.hasSuffix(")")
        return compound && !wrapped ? "(\(t))" : t
    }

    struct Walker {
        let src: [Character]
        var i = 0

        init(_ s: String) { src = Array(s) }

        /// Everything up to `stop` (a closing brace), or to the end.
        mutating func run(stop: Character? = nil) -> String {
            var out = ""
            while i < src.count {
                if let stop, src[i] == stop {
                    i += 1
                    return out
                }
                out += atom()
            }
            return out
        }

        /// One argument: a braced group, a command, or a single character.
        mutating func arg() -> String {
            while i < src.count, src[i] == " " { i += 1 }
            guard i < src.count else { return "" }
            if src[i] == "{" {
                i += 1
                return run(stop: "}")
            }
            return atom()
        }

        /// `[n]` after `\sqrt`, if there is one.
        mutating func optional() -> String? {
            guard i < src.count, src[i] == "[",
                  let end = src[i...].firstIndex(of: "]") else { return nil }
            var inner = Walker(String(src[(i + 1)..<end]))
            let body = inner.run()
            i = end + 1
            return body
        }

        mutating func atom() -> String {
            let c = src[i]
            i += 1
            switch c {
            case "{": return run(stop: "}")
            case "}": return ""
            case "^": return TexUnicode.script(arg(), TexUnicode.sup, "^")
            case "_": return TexUnicode.script(arg(), TexUnicode.sub, "_")
            case "~", "&": return " "
            case "\\": break
            default: return String(c)
            }
            var name = ""
            while i < src.count, src[i].isASCII, src[i].isLetter {
                name.append(src[i])
                i += 1
            }
            if name.isEmpty, i < src.count {
                name = String(src[i])
                i += 1
            }
            return command(name)
        }

        func find(_ needle: [Character], from start: Int) -> Int? {
            guard !needle.isEmpty else { return nil }
            var j = start
            while j + needle.count <= src.count {
                if Array(src[j..<(j + needle.count)]) == needle { return j }
                j += 1
            }
            return nil
        }

        mutating func command(_ name: String) -> String {
            switch name {
            case "frac", "dfrac", "tfrac", "cfrac":
                let num = arg()
                let den = arg()
                return "\(TexUnicode.part(num))/\(TexUnicode.part(den))"
            case "binom":
                let n = arg().trimmingCharacters(in: .whitespacesAndNewlines)
                let k = arg().trimmingCharacters(in: .whitespacesAndNewlines)
                return "C(\(n), \(k))"
            case "sqrt":
                let n = optional()
                let body = TexUnicode.part(arg())
                let index = (n?.isEmpty == false) ? TexUnicode.script(n!, TexUnicode.sup, "^") : ""
                return index + "√" + body
            case "begin":
                let env = arg()
                let endTag = Array("\\end{\(env)}")
                let stop = find(endTag, from: i)
                let body = String(src[min(i, src.count)..<(stop ?? src.count)])
                i = stop.map { $0 + endTag.count } ?? src.count
                let rows = body.components(separatedBy: "\\\\")
                    .map { row -> String in
                        var w = Walker(row)
                        return w.run().split(whereSeparator: \.isWhitespace).joined(separator: " ")
                    }
                    .filter { !$0.isEmpty }
                return env.contains("matrix")
                    ? "[\(rows.joined(separator: "; "))]"
                    : rows.joined(separator: "; ")
            case "end":
                _ = arg()
                return ""
            case "mathbb", "Bbb":
                return arg().map { TexUnicode.blackboard[$0] ?? String($0) }.joined()
            case "mathcal", "mathscr", "mathfrak":
                return arg()
            default:
                break
            }
            if TexUnicode.pass.contains(name) { return arg() }
            if let mark = TexUnicode.accents[name] { return arg() + mark }
            if TexUnicode.functions.contains(name) { return name == "bmod" ? " mod " : name }
            if TexUnicode.silent.contains(name) { return "" }
            if let symbol = TexUnicode.symbols[name] { return symbol }
            // Unknown: the name is still more readable than the backslash.
            return name
        }
    }

    static let symbols: [String: String] = [
        "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε",
        "zeta": "ζ", "eta": "η", "theta": "θ", "vartheta": "ϑ", "iota": "ι", "kappa": "κ",
        "lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "varpi": "ϖ", "rho": "ρ",
        "varrho": "ϱ", "sigma": "σ", "varsigma": "ς", "tau": "τ", "upsilon": "υ", "phi": "φ",
        "varphi": "φ", "chi": "χ", "psi": "ψ", "omega": "ω", "Gamma": "Γ", "Delta": "Δ",
        "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ", "Upsilon": "Υ",
        "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω",
        "cdot": "·", "times": "×", "div": "÷", "pm": "±", "mp": "∓", "ast": "∗", "star": "⋆",
        "circ": "∘", "bullet": "•", "le": "≤", "leq": "≤", "ge": "≥", "geq": "≥", "ne": "≠",
        "neq": "≠", "approx": "≈", "sim": "∼", "simeq": "≃", "cong": "≅", "equiv": "≡",
        "propto": "∝", "ll": "≪", "gg": "≫", "lt": "<", "gt": ">", "infty": "∞",
        "partial": "∂", "nabla": "∇", "sum": "∑", "prod": "∏", "int": "∫", "iint": "∬",
        "oint": "∮", "forall": "∀", "exists": "∃", "nexists": "∄", "neg": "¬", "lnot": "¬",
        "land": "∧", "wedge": "∧", "lor": "∨", "vee": "∨", "oplus": "⊕", "otimes": "⊗",
        "in": "∈", "notin": "∉", "ni": "∋", "subset": "⊂", "subseteq": "⊆", "supset": "⊃",
        "supseteq": "⊇", "cup": "∪", "cap": "∩", "setminus": "∖", "emptyset": "∅",
        "varnothing": "∅", "to": "→", "rightarrow": "→", "leftarrow": "←", "gets": "←",
        "leftrightarrow": "↔", "Rightarrow": "⇒", "implies": "⇒", "Leftarrow": "⇐",
        "Leftrightarrow": "⇔", "iff": "⇔", "mapsto": "↦", "uparrow": "↑", "downarrow": "↓",
        "mid": "|", "vert": "|", "lvert": "|", "rvert": "|", "Vert": "‖", "lVert": "‖",
        "rVert": "‖", "parallel": "∥", "perp": "⊥", "angle": "∠", "triangle": "△",
        "langle": "⟨", "rangle": "⟩", "lfloor": "⌊", "rfloor": "⌋", "lceil": "⌈",
        "rceil": "⌉", "ldots": "…", "dots": "…", "cdots": "⋯", "vdots": "⋮", "ddots": "⋱",
        "therefore": "∴", "because": "∵", "hbar": "ℏ", "ell": "ℓ", "Re": "ℜ", "Im": "ℑ",
        "aleph": "ℵ", "prime": "′", "degree": "°", "top": "⊤", "bot": "⊥", "dagger": "†",
        "{": "{", "}": "}", "%": "%", "$": "$", "&": "&", "#": "#", "_": "_",
        ",": " ", ";": " ", ":": " ", "!": "", " ": " ", "quad": " ", "qquad": "  ",
        "\\": "; ",
    ]

    /// Commands whose argument is shown as it is.
    static let pass: Set<String> = [
        "text", "textrm", "textbf", "textit", "mathrm", "mathbf", "mathit", "mathsf",
        "mathtt", "boldsymbol", "bm", "operatorname", "mbox", "emph", "displaystyle",
        "textstyle", "underline", "overline", "boxed",
    ]

    /// Accents, as the combining mark after their argument.
    static let accents: [String: String] = [
        "hat": "\u{0302}", "widehat": "\u{0302}", "bar": "\u{0304}", "vec": "\u{20D7}",
        "dot": "\u{0307}", "ddot": "\u{0308}", "tilde": "\u{0303}", "widetilde": "\u{0303}",
    ]

    static let blackboard: [Character: String] = [
        "R": "ℝ", "N": "ℕ", "Z": "ℤ", "Q": "ℚ", "C": "ℂ", "P": "ℙ", "E": "𝔼",
    ]

    /// Named functions print as their name: `\sin x` → `sin x`.
    static let functions: Set<String> = [
        "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
        "sinh", "cosh", "tanh", "log", "ln", "lg", "exp", "lim", "liminf", "limsup",
        "max", "min", "sup", "inf", "det", "dim", "ker", "deg", "gcd", "arg", "Pr",
        "mod", "bmod", "rank", "tr",
    ]

    /// Dropped outright: sizing that has no Unicode reading.
    static let silent: Set<String> = [
        "left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr",
        "biggl", "biggr", "limits", "nolimits", "middle",
    ]

    static let sup: [Character: String] = [
        "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶",
        "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼",
        "(": "⁽", ")": "⁾", "n": "ⁿ", "i": "ⁱ", "a": "ᵃ", "b": "ᵇ", "c": "ᶜ", "d": "ᵈ",
        "e": "ᵉ", "f": "ᶠ", "g": "ᵍ", "h": "ʰ", "j": "ʲ", "k": "ᵏ", "l": "ˡ", "m": "ᵐ", "o": "ᵒ",
        "p": "ᵖ", "r": "ʳ", "s": "ˢ", "t": "ᵗ", "u": "ᵘ", "v": "ᵛ", "w": "ʷ", "x": "ˣ", "y": "ʸ",
        "z": "ᶻ", "T": "ᵀ", "′": "′", "*": "*", "∗": "*",
    ]

    static let sub: [Character: String] = [
        "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆",
        "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋", "=": "₌",
        "(": "₍", ")": "₎", "a": "ₐ", "e": "ₑ", "h": "ₕ", "i": "ᵢ", "j": "ⱼ", "k": "ₖ",
        "l": "ₗ", "m": "ₘ", "n": "ₙ", "o": "ₒ", "p": "ₚ", "r": "ᵣ", "s": "ₛ", "t": "ₜ",
        "u": "ᵤ", "v": "ᵥ", "x": "ₓ",
    ]
}
