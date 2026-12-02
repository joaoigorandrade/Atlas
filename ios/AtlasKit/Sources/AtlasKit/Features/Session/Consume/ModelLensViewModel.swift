import Observation
import SwiftUI

/// One lens over a section — the same material, walked through a beat at a
/// time. The prose behind it is never swapped.
///
/// The beats live in the run's warm cache rather than here, keyed on the
/// section and the lens: reopening a walkthrough is a read, not a second
/// generation, and it is in `run_states.caches` for the next launch and for the
/// browser. See `Warm.swift`.
@Observable
@MainActor
final class ModelLensViewModel {
    private(set) var message = ""
    /// More beats are still on the way.
    private(set) var streaming = true
    /// Beats revealed so far — one at a time, on a clock, so the view reads as
    /// a sequence whether the beats streamed in over ten seconds or came back
    /// cached in ten milliseconds.
    private(set) var revealed = 1

    /// How long one beat holds the floor before the next reveals itself
    /// (`BEAT_MS`). Skippable either way.
    static let beat: Duration = .milliseconds(3400)

    let request: LensRequest
    private let store: AtlasStore
    private let node: ConceptNode

    init(store: AtlasStore, node: ConceptNode, request: LensRequest) {
        self.store = store
        self.node = node
        self.request = request
    }

    var beats: [ConsumeModelBeat] { store.lens(node, request.chunk, request.lens) }
    var shown: Int { min(revealed, beats.count) }
    /// Every beat is out and nothing more is coming.
    var done: Bool { shown >= beats.count && !streaming }

    func revealNext() { withAnimation(Motion.standard) { revealed += 1 } }
    func revealAll() { withAnimation(Motion.standard) { revealed = beats.count } }

    func load() async {
        streaming = true
        if let error = await store.model(node, request.chunk, request.lens, context: request.context) {
            message = ErrorCopy.sentence(for: error, doing: String(localized: "abrir essa visão"))
        }
        streaming = false
    }
}
