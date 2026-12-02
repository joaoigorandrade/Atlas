import Foundation

// Review's one write besides the grade: a wrong or useless card taken out of
// rotation, and put back (`retainSuspend`/`retainUndo` in `useRetainUndo.ts`).

extension AtlasStore {
    /// Suspend a card. It leaves today's deck now and the write settles behind
    /// it, like a grade.
    func suspend(_ card: ReviewCard) {
        deck.removeAll { $0.id == card.id }
        guard let topicId else { return }
        Task {
            guard let token = await bearer() else { return }
            do { try await runs.suspendCards(topicId, ids: [card.id], suspended: true, token: token) }
            catch { saveFailed = true }
        }
    }

    /// Put a suspended card back — the undo of the above.
    func unsuspend(_ card: ReviewCard) {
        if !deck.contains(where: { $0.id == card.id }) { deck.insert(card, at: 0) }
        guard let topicId else { return }
        Task {
            guard let token = await bearer() else { return }
            do { try await runs.suspendCards(topicId, ids: [card.id], suspended: false, token: token) }
            catch { saveFailed = true }
        }
    }
}
