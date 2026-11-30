import Observation
import SwiftUI

/// The mock exam's screen model (`useExam` + the per-question state the web's
/// `ExamQuestionCard` / `OpenAnswer` keep). The paper itself — the stream, the
/// picks, the score, the history — is `AtlasStore.exam`; this owns what the
/// screen adds on top: the answer mode, the draft, and the judge calls that
/// map an own-words answer onto an option.
@Observable
@MainActor
final class ExamViewModel {
    enum Mode { case open, choices }

    let store: AtlasStore
    let dictation = Dictation()

    /// Kept across questions: a learner who switched to the choices meant it.
    var mode: Mode = .open { didSet { rewriting = false } }
    /// "Mudar resposta" reopened the box on a question already answered.
    var rewriting = false
    var draft = ""
    /// The questions whose own-words answer is with the judge right now.
    private(set) var judging: Set<String> = []
    /// The question whose last judge call failed.
    private(set) var failed: String?

    init(store: AtlasStore) {
        self.store = store
        draft = question.flatMap { session.written[$0.id] } ?? ""
    }

    var session: ExamSession { store.exam.session }
    var question: ExamQuestion? {
        session.questions.indices.contains(session.index) ? session.questions[session.index] : nil
    }
    var pick: Int? { question.flatMap { session.picks[$0.id] } }
    var written: String? { question.flatMap { session.written[$0.id] } }
    var isJudging: Bool { question.map { judging.contains($0.id) } ?? false }
    var judgeFailed: Bool { question != nil && failed == question?.id }
    var isLast: Bool { session.index + 1 >= session.total }
    var showOpen: Bool { mode == .open && (pick == nil || rewriting) }
    var canNext: Bool { pick != nil && !rewriting && !session.waiting }
    var answered: Int { session.questions.count(where: { session.picks[$0.id] != nil }) }

    /// Every concept the paper may draw on: the map less its repairs.
    var concepts: Int {
        let core = store.graph.nodes.filter { $0.gap != true && $0.isCore }.count
        return core > 0 ? core : store.graph.nodes.count
    }

    func label(_ nodeId: String) -> String { store.graph.byId[nodeId]?.label ?? nodeId }

    /// The estimate under the start button — minutes a question takes, by
    /// difficulty (`MIN_PER_QUESTION`).
    var minutes: Int {
        let per: Double = switch session.difficulty { case .easy: 0.75; case .medium: 1.5; case .hard: 2.5 }
        return max(1, Int((Double(session.count) * per).rounded()))
    }

    var score: ExamScore { examScore(session.questions, session.picks) }
    var previous: ExamAttempt? { previousAttempt(store.exam.attempts, session.paperId) }

    // MARK: - Actions

    func configure(count: Int? = nil, difficulty: ExamDifficulty? = nil) {
        store.examAct(.configure(count: count, difficulty: difficulty))
    }

    func start() { store.startExam(); questionChanged() }
    func toSetup() { store.examAct(.setup) }
    func next() { store.examAct(.next); questionChanged() }
    func back() { store.examAct(.back); questionChanged() }

    func choose(_ index: Int) {
        guard mode == .choices, let question else { return }
        rewriting = false
        store.examAct(.pick(id: question.id, choice: index))
    }

    func rewrite() { draft = written ?? draft; rewriting = true }

    /// A fresh box per question: a draft must not carry over to the next.
    private func questionChanged() {
        rewriting = false
        draft = written ?? ""
    }

    /// The learner's own words, judged onto the option they mean (the judge's
    /// `choice` mode, `fetchJudgeChoice`). Recorded on the question it answers,
    /// wherever the learner is by the time it comes back.
    func submit() {
        let answer = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let question, !answer.isEmpty, !judging.contains(question.id) else { return }
        let id = question.id
        let context: [String: JSONValue] = [
            "topic": .string(store.subject), "nodeLabel": .string(label(question.nodeId)),
            "question": .string(question.q), "options": .array(question.opts.map(JSONValue.string)),
            "answer": .string(answer), "language": .string(AtlasAPI.language),
        ]
        judging.insert(id)
        failed = nil
        Task {
            defer { judging.remove(id) }
            do {
                let verdict: ChoiceJudgement = try await store.api.judge("choice", context)
                store.examAct(.pick(id: id, choice: verdict.index, text: answer))
                if self.question?.id == id { rewriting = false }
            } catch {
                failed = id
            }
        }
    }
}

/// `ChoiceJudgement` — the option the answer was read as (-1 for none).
private struct ChoiceJudgement: Decodable, Sendable {
    let index: Int
}
