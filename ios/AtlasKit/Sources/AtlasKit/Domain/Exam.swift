import Foundation

// The mock exam that closes a map — the port of `lib/curriculum/exam.ts` and
// `examHistory.ts`. Types, the reducer and the score only: the questions are
// written by the server (`kind: "exam"`, streamed one per frame), and the paper
// and its history stay on this device per topic (`ExamStore`), as the web
// keeps them in `localStorage`.
//
// It is not a phase: it reads the map and writes nothing to it. A concept the
// learner misses is pointed back to on the map.

public let examSizes = [5, 10, 20, 30]
public enum ExamDifficulty: String, Codable, Sendable, CaseIterable { case easy, medium, hard }

/// The most concepts one exam request names — the server's list cap.
public let examPoolMax = 30
/// At or above this share right, the exam reads as passed.
public let examPassPct = 70
/// Four options per question, as every closed form in the app is.
public let examOptions = 4
/// How many finished papers a map remembers.
public let examHistoryMax = 20

public struct ExamQuestion: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    /// The concept this question tests — one of the pool's ids.
    public let nodeId: String
    public let q: String
    public let opts: [String]
    public let correctIndex: Int
    /// Why the right answer is right, shown on the results page only.
    public let explain: String

    /// A question this build can sit: four options and a key among them.
    var valid: Bool { opts.count == examOptions && (0..<examOptions).contains(correctIndex) }
}

/// Every core concept is mastered — the map is finished and the exam opens.
/// Mirrors `mapFinished`.
public func mapFinished(_ graph: ConceptGraph, _ states: StateMap) -> Bool {
    let core = graph.nodes.filter(\.isCore)
    return !core.isEmpty && core.allSatisfy { states[$0.id] == .mastered }
}

/// `k` of `n` indices spaced evenly across `0..<n` from a random phase, so a
/// retake asks about other concepts. Mirrors `spacedPicks`.
public func spacedPicks(_ n: Int, _ k: Int, rand: () -> Double = { .random(in: 0..<1) }) -> [Int] {
    guard k > 0, n > 0 else { return [] }
    if k >= n { return Array(0..<n) }
    let step = Double(n) / Double(k)
    let phase = min(max(rand(), 0), 0.999999)
    return (0..<k).map { Int((Double($0) + phase) * step) }
}

/// The concepts a paper is written over: the map's own nodes, in map order,
/// thinned evenly to the request cap. Mirrors `examPool`.
public func examPool(_ graph: ConceptGraph, rand: () -> Double = { .random(in: 0..<1) })
    -> [(id: String, label: String)]
{
    let nodes = graph.nodes.filter { $0.gap != true && $0.isCore }
    let pool = nodes.isEmpty ? graph.nodes : nodes
    let picked = pool.count <= examPoolMax
        ? pool
        : spacedPicks(pool.count, examPoolMax, rand: rand).map { pool[$0] }
    return picked.map { ($0.id, $0.label) }
}

// MARK: - The session

public enum ExamStage: String, Codable, Sendable { case setup, writing, taking, done }

/// Why the last paper did not arrive whole: nothing came, it came empty, or it
/// stopped part-way (the learner sits what did arrive).
public enum ExamError: String, Codable, Sendable { case write, empty, short }

public struct ExamSession: Codable, Sendable, Equatable {
    public var stage: ExamStage = .setup
    public var count = 10
    public var difficulty: ExamDifficulty = .medium
    /// Which request this paper is. Every arrival names it, so a paper landing
    /// after the learner left, or after a second start, is dropped.
    public var paperId = ""
    public var questions: [ExamQuestion] = []
    /// More questions are still streaming in.
    public var arriving = false
    /// The option each question was answered with; -1 is an own-words answer
    /// that matched none of them.
    public var picks: [String: Int] = [:]
    /// What the learner wrote, when the pick came from their own words.
    public var written: [String: String] = [:]
    public var index = 0
    public var error: ExamError?

    public init() {}

    /// The paper's length as the learner should read it.
    public var total: Int { arriving ? max(count, questions.count) : questions.count }

    /// On the last question that has arrived, with more coming.
    public var waiting: Bool { stage == .taking && arriving && index + 1 >= questions.count }
}

public enum ExamAction: Sendable {
    case configure(count: Int? = nil, difficulty: ExamDifficulty? = nil)
    case writing(paperId: String)
    case arrived(paperId: String, question: ExamQuestion)
    case loaded(paperId: String, questions: [ExamQuestion])
    case failed(paperId: String)
    case pick(id: String, choice: Int, text: String? = nil)
    case next, back, setup, reset
}

/// Mirrors `examReducer`, case for case.
public func examReducer(_ s: ExamSession, _ a: ExamAction) -> ExamSession {
    var s = s
    switch a {
    case .configure(let count, let difficulty):
        guard s.stage == .setup else { return s }
        if let count, examSizes.contains(count) { s.count = count }
        if let difficulty { s.difficulty = difficulty }
        s.error = nil
        return s
    case .writing(let paperId):
        var next = ExamSession()
        next.count = s.count
        next.difficulty = s.difficulty
        next.stage = .writing
        next.paperId = paperId
        next.arriving = true
        return next
    case .arrived(let paperId, let question):
        guard paperId == s.paperId, s.arriving, s.stage == .writing || s.stage == .taking else { return s }
        if let at = s.questions.firstIndex(where: { $0.id == question.id }) {
            s.questions[at] = question
        } else {
            s.questions.append(question)
        }
        s.stage = .taking
        return s
    case .loaded(let paperId, let questions):
        guard paperId == s.paperId, s.arriving else { return s }
        guard !questions.isEmpty else {
            s.stage = .setup; s.arriving = false; s.questions = []; s.error = .empty
            return s
        }
        let ids = Set(questions.map(\.id))
        s.stage = .taking
        s.arriving = false
        s.questions = questions
        s.picks = s.picks.filter { ids.contains($0.key) }
        s.written = s.written.filter { ids.contains($0.key) }
        s.index = min(s.index, questions.count - 1)
        return s
    case .failed(let paperId):
        guard paperId == s.paperId, s.arriving else { return s }
        s.arriving = false
        if s.questions.isEmpty { s.stage = .setup; s.error = .write } else { s.error = .short }
        return s
    case .pick(let id, let choice, let text):
        // Addressed by id: an own-words answer is judged by a model call, and
        // the learner may have moved on by the time it is read.
        guard s.stage == .taking, s.questions.contains(where: { $0.id == id }) else { return s }
        s.picks[id] = choice >= 0 ? choice : -1
        let trimmed = text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        s.written[id] = trimmed.isEmpty ? nil : trimmed
        return s
    case .next:
        guard s.stage == .taking, s.questions.indices.contains(s.index),
              s.picks[s.questions[s.index].id] != nil else { return s }
        if s.index + 1 < s.questions.count { s.index += 1; return s }
        if !s.arriving { s.stage = .done }
        return s
    case .back:
        if s.stage == .taking, s.index > 0 { s.index -= 1 }
        return s
    case .setup:
        var next = ExamSession()
        next.count = s.count
        next.difficulty = s.difficulty
        return next
    case .reset:
        return ExamSession()
    }
}

// MARK: - The score

public struct ExamConceptScore: Codable, Sendable, Hashable {
    public let nodeId: String
    public var correct: Int
    public var total: Int
}

public struct ExamScore: Sendable, Equatable {
    public let correct: Int
    public let total: Int
    public let pct: Int
    public let passed: Bool
    /// One row per concept asked about, weakest first.
    public let byConcept: [ExamConceptScore]
}

/// Mirrors `examScore`.
public func examScore(_ questions: [ExamQuestion], _ picks: [String: Int]) -> ExamScore {
    var rows: [String: ExamConceptScore] = [:]
    var order: [String] = []
    var correct = 0
    for q in questions {
        let right = picks[q.id] == q.correctIndex
        if right { correct += 1 }
        if rows[q.nodeId] == nil { order.append(q.nodeId) }
        var row = rows[q.nodeId] ?? ExamConceptScore(nodeId: q.nodeId, correct: 0, total: 0)
        row.total += 1
        if right { row.correct += 1 }
        rows[q.nodeId] = row
    }
    let total = questions.count
    let pct = total > 0 ? Int((Double(correct) / Double(total) * 100).rounded()) : 0
    // Stable, like `Array.prototype.sort`: ties keep first-asked order.
    let byConcept = order.compactMap { rows[$0] }.enumerated().sorted { a, b in
        let (x, y) = (Double(a.element.correct) / Double(a.element.total),
                      Double(b.element.correct) / Double(b.element.total))
        if x != y { return x < y }
        if a.element.total != b.element.total { return a.element.total > b.element.total }
        return a.offset < b.offset
    }.map(\.element)
    return ExamScore(correct: correct, total: total, pct: pct, passed: pct >= examPassPct, byConcept: byConcept)
}

// MARK: - History

public struct ExamAttempt: Codable, Sendable, Hashable, Identifiable {
    /// The paper's id — recording the same paper twice keeps one row.
    public let id: String
    /// When it was finished, ISO.
    public let at: String
    public let count: Int
    public let difficulty: ExamDifficulty
    public let correct: Int
    public let total: Int
    public let pct: Int
    public let byConcept: [ExamConceptScore]
}

public func examAttempt(_ s: ExamSession, at: String) -> ExamAttempt {
    let score = examScore(s.questions, s.picks)
    return ExamAttempt(id: s.paperId, at: at, count: s.count, difficulty: s.difficulty,
                       correct: score.correct, total: score.total, pct: score.pct,
                       byConcept: score.byConcept)
}

/// Newest last, one row per paper, at most `examHistoryMax`.
public func recordAttempt(_ history: [ExamAttempt], _ attempt: ExamAttempt) -> [ExamAttempt] {
    Array((history.filter { $0.id != attempt.id } + [attempt]).suffix(examHistoryMax))
}

/// The paper finished before this one, if any — what the result compares to.
public func previousAttempt(_ history: [ExamAttempt], _ paperId: String) -> ExamAttempt? {
    history.last { $0.id != paperId }
}

/// A map's session and its history as one state, so the map they belong to
/// travels with them — the port of `ExamBook` / `examBookReducer`.
public struct ExamBook: Sendable, Equatable {
    public var topicId: String?
    public var session = ExamSession()
    public var attempts: [ExamAttempt] = []

    public init(topicId: String? = nil, saved: ExamSave = ExamSave()) {
        self.topicId = topicId
        session = saved.session ?? ExamSession()
        attempts = saved.attempts
    }

    /// Apply `action`, recording the paper in the same step that finishes it.
    mutating func apply(_ action: ExamAction, at: String = ISODate.now()) {
        let next = examReducer(session, action)
        guard next != session else { return }
        let finished = session.stage != .done && next.stage == .done
        session = next
        if finished { attempts = recordAttempt(attempts, examAttempt(next, at: at)) }
    }

    /// What of the book is worth keeping: a whole paper being sat, or a
    /// finished one — a paper still arriving cannot be resumed.
    public var save: ExamSave {
        let keep = (session.stage == .taking && !session.arriving) || session.stage == .done
        return ExamSave(session: keep ? session : nil, attempts: attempts)
    }
}

/// What is stored per topic. Decoded leniently — storage outlives the code
/// that wrote it, so anything malformed is dropped, never trusted. Mirrors
/// `parseExamSave`.
public struct ExamSave: Codable, Sendable, Equatable {
    public var session: ExamSession?
    public var attempts: [ExamAttempt] = []

    public init(session: ExamSession? = nil, attempts: [ExamAttempt] = []) {
        self.session = session
        self.attempts = attempts
    }

    public init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let attempts: [ExamAttempt] = c.lenientList(.attempts)
        self.attempts = Array(attempts.suffix(examHistoryMax))
        session = (try? c.decodeIfPresent(ExamSession.self, forKey: .session)).flatMap { $0 }.flatMap(Self.resumable)
    }

    private enum CodingKeys: String, CodingKey { case session, attempts }

    /// A stored session this build can resume: one being sat or finished,
    /// every question valid, and a finished paper with every question answered.
    private static func resumable(_ s: ExamSession) -> ExamSession? {
        guard s.stage == .taking || s.stage == .done, !s.questions.isEmpty,
              s.questions.allSatisfy(\.valid) else { return nil }
        if s.stage == .done, s.questions.contains(where: { s.picks[$0.id] == nil }) { return nil }
        var kept = s
        kept.arriving = false
        kept.count = examSizes.contains(s.count) ? s.count : 10
        kept.index = min(max(s.index, 0), s.questions.count - 1)
        kept.error = s.error == .short ? .short : nil
        return kept
    }
}

extension ExamSession {
    /// Lenient per field, like the web's `asSession`: a missing key falls back
    /// rather than failing the whole save.
    public init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.init()
        stage = try c.decode(ExamStage.self, forKey: .stage)
        paperId = try c.decode(String.self, forKey: .paperId)
        questions = try c.decode([ExamQuestion].self, forKey: .questions)
        count = c.lenient(.count, default: 10)
        difficulty = c.lenient(.difficulty, default: ExamDifficulty.medium)
        picks = c.lenient(.picks, default: [String: Int]())
        written = c.lenient(.written, default: [String: String]())
        index = c.lenient(.index, default: 0)
        error = c.lenient(.error, default: ExamError?.none)
    }
}
