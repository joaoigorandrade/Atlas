import Observation
import SwiftUI

/// Explain's state: the five cards revealed one at a time, then the listener's
/// misconception and the replies still worth trying.
@Observable
@MainActor
final class ExplainViewModel {
    private(set) var session: ExplainSession
    private(set) var writing = true
    private(set) var message = ""

    private let pass: SessionViewModel

    init(session pass: SessionViewModel) {
        self.pass = pass
        session = ExplainSession(nodeId: pass.node.id)
    }

    var node: ConceptNode { pass.node }
    var content: ExplainContent? { pass.store.modelExplanation(node) }
    /// Nothing landed and nothing is coming.
    var failed: Bool { !writing && content == nil }
    var waitingCopy: String {
        message.isEmpty ? String(localized: "Montando como explicar isso…") : message
    }

    var cards: [ExplainCard] { Array(ExplainCard.allCases.prefix(session.revealed)) }
    var checking: Bool { session.checking }
    var picked: ExplainReply? { session.picked.flatMap { content?.listener.replies[safe: $0] } }
    /// The replies still on offer, by their index in the check.
    var open: [(index: Int, reply: ExplainReply)] {
        (content?.listener.replies ?? []).enumerated()
            .filter { !session.tried.contains($0.offset) }
            .map { ($0.offset, $0.element) }
    }

    func reveal() { withAnimation(Motion.standard) { session.reveal() } }

    func pick(_ index: Int, read: String? = nil) {
        guard let content else { return }
        withAnimation(Motion.standard) { session.pick(index, content, read: read) }
    }

    // The reply, said in the learner's own words first and mapped onto the
    // replies still open by the `choice` judge — which needs two to map onto.
    var draft = ""
    var ownWords = true
    private(set) var judging = false
    private(set) var judgeError = ""
    let dictation = Dictation()
    var asksOwnWords: Bool { ownWords && open.count > 1 }
    var read: String? { session.read }

    func say() {
        guard !judging, let content else { return }
        let said = draft.trimmed
        let offered = open
        guard !said.isEmpty, offered.count > 1 else { return }
        dictation.flush()
        judging = true
        judgeError = ""
        Task {
            defer { judging = false }
            do {
                let verdict = try await pass.store.judgeChoice(
                    nodeLabel: node.label,
                    question: "\(content.listener.says)\n\n\(String(localized: "O que você responde?"))",
                    options: offered.map(\.reply.label), answer: said)
                draft = ""
                pick(offered[safe: verdict.index]?.index ?? -1, read: verdict.read)
            } catch {
                judgeError = ErrorCopy.sentence(for: error, doing: String(localized: "ler sua resposta"))
            }
        }
    }

    func load() async {
        writing = true
        message = ""
        if let error = await pass.store.explain(node) {
            message = ErrorCopy.sentence(for: error, doing: String(localized: "montar a explicação"))
        }
        writing = false
    }

    /// On to the next rung of the plan. Explain always closes — it models an
    /// explanation rather than proving anything (`explainPassed` on the web
    /// is `session.done`).
    func advance() { pass.advance() }

    var handOffLabel: LocalizedStringKey { pass.handOffLabel }
    var handOffTint: Color { pass.handOffTint }
}
