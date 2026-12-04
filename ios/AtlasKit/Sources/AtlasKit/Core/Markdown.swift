import Foundation

/// The model writes markdown emphasis into its prose, and the reading pass is
/// where that shows: `Text(verbatim:)` put the `*asterisks*` on screen, one per
/// emphasised term, in the longest surface in the app.
///
/// The port of `lib/rich.ts`, and for the same reason it is one function rather
/// than two — what is drawn and what is spoken have to be the same string, or a
/// voice reads "asterisk linearmente independente asterisk" over prose that
/// shows neither. `Text(_ key:)` would parse the markdown but also look the
/// whole paragraph up as a localization key; `AttributedString` does exactly
/// the first and nothing else.
public enum Markdown {
    /// The prose with its emphasis rendered rather than printed.
    public static func rich(_ text: String) -> AttributedString {
        // `inlineOnlyPreservingWhitespace`: a section body is paragraphs, not a
        // document — full parsing would eat the leading spaces of a worked step
        // and read a lone `1.` as a list.
        (try? AttributedString(
            markdown: readingMath(text, escaped: true),
            options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        )) ?? AttributedString(readingMath(text, escaped: false))
    }

    /// `\(…\)`, `\[…\]`, `$$…$$` and `$…$` — the delimiters `web/lib/rich.ts`
    /// reads, `$` by pandoc's rule so "$5 and $10" stays prose.
    // Immutable after init; safe to share across isolation domains.
    nonisolated(unsafe) private static let math = try! NSRegularExpression(
        pattern: #"\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\\\(([\s\S]+?)\\\)|\$([^\s$](?:[^$\n]*?[^\s$\\])?)\$(?!\d)"#
    )

    /// Every formula replaced by its Unicode reading (`TexUnicode`) before the
    /// markdown pass — so `x_i` inside one is not read as emphasis. `escaped`
    /// shields the reading's own `*` and `_` from that pass.
    static func readingMath(_ text: String, escaped: Bool) -> String {
        let ns = text as NSString
        var out = ""
        var last = 0
        for m in math.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            out += ns.substring(with: NSRange(location: last, length: m.range.location - last))
            let group = (1...4).map { m.range(at: $0) }.first { $0.location != NSNotFound }
            let tex = group.map { ns.substring(with: $0) }?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let read = TexUnicode.read(tex)
            let shown = read.isEmpty ? tex : read
            out += escaped ? escape(shown) : shown
            last = m.range.location + m.range.length
        }
        return out + ns.substring(from: last)
    }

    private static func escape(_ s: String) -> String {
        var out = ""
        for c in s {
            if "\\*_`[]".contains(c) { out.append("\\") }
            out.append(c)
        }
        return out
    }

    /// The same string with the markers gone and no styling — what the voice is
    /// handed, so it speaks what the reader sees.
    public static func plain(_ text: String) -> String { String(rich(text).characters) }
}
