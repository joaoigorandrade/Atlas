import Observation
import SwiftUI

/// "Perfil" — who is signed in and what the run adds up to. Every figure and
/// every sentence on the screen is derived here.
@Observable
@MainActor
final class ProfileViewModel {
    private let store: AtlasStore

    init(store: AtlasStore) { self.store = store }

    var email: String { store.session?.email ?? "" }
    var name: String { Self.displayName(email) }

    /// The address's words, capitalised — the web's `displayName` when sign-in
    /// gave no name, which on iOS it never does. Início greets by it too.
    static func displayName(_ email: String) -> String {
        let local = email.split(separator: "@").first.map(String.init) ?? ""
        return local.split(whereSeparator: { "._-".contains($0) }).map(\.capitalized).joined(separator: " ")
    }

    /// The web's four headline stats, live: the streak, the concepts
    /// mastered, the frontier, and how much of the open map is mastered.
    var streak: Int { store.streak }
    var masteredCount: String { "\(store.masteredCount)" }
    var frontierCount: String { "\(store.frontier.count)" }
    var masteredShare: String { store.mastered.formatted(.percent.precision(.fractionLength(0))) }

    /// "Aprendendo atualmente para": the open map's size (`goalLabel`).
    var goalLabel: String { String(localized: "\(store.graph.nodes.count(where: \.isCore)) conceitos") }

    /// The interests as the learner wrote them, split once rather than in `body`.
    var interests: [String] {
        store.interests
            .split(whereSeparator: { ",;".contains($0) })
            .map { String($0).trimmed }
            .filter { !$0.isEmpty }
    }

    /// The review schedule row (`reviewSummary`): "clear" has to mean the
    /// queue is empty, not that the budget is spent. The session, not the
    /// debt — the same number Início says. See `AtlasStore.dueToday`.
    var reviewSummary: String {
        let due = store.dueToday
        if due == 0 {
            let fresh = store.freshConcepts
            return fresh > 0
                ? String(localized: "\(fresh) conceitos recém-aprendidos prontos para a primeira revisão")
                : String(localized: "A fila de hoje está zerada — novos cards aparecem conforme a memória enfraquece")
        }
        return String(localized: "\(due) cards para hoje · ~\(Int((Double(due) * cardMinutes).rounded())) min de orçamento")
    }

    /// The sign-out dialog is up.
    var confirmingSignOut = false

    func signOut() async { await store.signOut() }
}
