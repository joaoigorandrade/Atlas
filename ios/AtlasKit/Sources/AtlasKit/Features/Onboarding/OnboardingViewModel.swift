import Observation
import SwiftUI

/// Screens 5–6, as one state machine: topic in, map out (docs/PLAN-FLOW.md §1 —
/// no goal, no date, no placement). A topic too broad for one map comes back as
/// scope offers instead, with "Só ir" to build its essential four.
///
/// It owns the map it is building and commits it to `AtlasStore` in one write
/// at `finish()`. Nothing half-built reaches the store, so the shell shows
/// onboarding for exactly as long as there is no map.
@Observable
@MainActor
public final class OnboardingViewModel {
    public enum Stage { case welcome, building }

    public private(set) var stage: Stage = .welcome
    public var form = OnboardingForm()

    /// The map as it assembles, and the count screen 6 reads out.
    public private(set) var graph = ConceptGraph()
    public private(set) var states: StateMap = [:]
    /// Sub-map offers when the topic was too broad for one map.
    public private(set) var scopes: [AtlasAPI.ScopeOffer] = []
    /// Honest failure copy, shown where the learner is — never an alert.
    public private(set) var message = ""
    /// A continent is being created for a picked offer — see `pick`.
    public private(set) var charting = false
    /// The run has been handed to the store. `finish()` must not upsert twice.
    public private(set) var committed = false

    private let store: AtlasStore
    private var build: Task<Void, Never>?
    /// The continent the next build joins, and whether it is a picked part or
    /// "Só ir". Consumed at the top of `buildMap`, so it applies to exactly the
    /// build it triggered — a fresh topic typed after it gets the offers back.
    private var continentId: String?
    private var scoped: (essentials: Bool, set: Bool) = (false, false)

    public init(store: AtlasStore) {
        self.store = store
        // `dailyTarget` is one value on the profile, not one per map.
        if dailyTargets.contains(store.dailyTarget) { form.target = store.dailyTarget }
        // An uncharted scope charted from "Seus mapas": straight to the build.
        if let charting = store.charting {
            store.charting = nil
            form.topic = charting.label
            continentId = charting.continentId
            scoped = (false, true)
            buildMap()
        }
    }

    /// Whether the welcome screen offers a way back to the maps already saved.
    public var canLeave: Bool { store.canLeaveNewMap }

    /// "Voltar" on the welcome screen: drop this new map and reopen the last one.
    public func leave() {
        guard stage == .welcome else { return }
        stopBuilding()
        Task { await store.leaveNewMap() }
    }

    // MARK: - A source to ground the map (`outlineUpload.ts`)

    /// What the source row says: reading, grounded, or nothing attached.
    public private(set) var sourceNote: String?
    public private(set) var readingSource = false
    private var reading: Task<Void, Never>?

    /// Read a picked file and hand its text to the map prompt, in either mode.
    public func attach(_ url: URL) {
        // A re-pick must not ground the map in the old source while the new
        // one is still being read.
        reading?.cancel()
        form.outline = nil
        let name = url.lastPathComponent
        sourceNote = String(localized: "Lendo \(name)…")
        readingSource = true
        message = ""
        reading = Task {
            defer { readingSource = false }
            do {
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                let text = try await store.api.extract(try Data(contentsOf: url), name: name)
                guard !Task.isCancelled else { return }
                form.outline = text
                sourceNote = String(localized: "Baseado em \(name) ✓ — o mapa vai seguir esse roteiro")
            } catch {
                guard !Task.isCancelled else { return }
                sourceNote = nil
                message = Self.sourceSentence(error)
            }
        }
    }

    private static func sourceSentence(_ error: Error) -> String {
        switch (error as? AtlasError)?.reason {
        case "file_too_big": String(localized: "Esse arquivo passa de 10 MB — corte para as páginas do sumário e tente de novo.")
        case "unsupported_type": String(localized: "Só PDF ou texto simples — ou cole o sumário direto como seu tópico.")
        case "no_text": String(localized: "Nenhum texto nesse arquivo — um PDF escaneado é só imagem. O tópico digitado ainda funciona.")
        default: (error as? AtlasError) == nil
            ? String(localized: "Não deu para ler esse arquivo — o tópico digitado ainda funciona.")
            : ErrorCopy.sentence(for: error, doing: String(localized: "ler esse arquivo"))
        }
    }

    /// Minimum time the assembly beat plays. A floor, not a target: SPEC §2
    /// calls it a deliberate "this is mine" moment, not a spinner to minimise.
    static let buildFloor = Duration.seconds(2.6)

    /// Fewest concepts that count as a map — `mapNodeBounds().min` on the one
    /// flow (1-4). Below it the stream was truncated, not short.
    static let mapMinimum = 1

    // MARK: - Screen 6, the build

    public func buildMap() {
        let topic = normalizedTopic(form.topic)
        guard !topic.isEmpty else {
            message = String(localized: "Diga primeiro o que você quer aprender.")
            return
        }
        // The subject is half the run row's primary key and `finish()` upserts
        // on it with no loaded row behind it: building a second "Cálculo I"
        // would replace the first one's cards, calibration and caches with
        // empties. Caught here rather than at the commit — it is knowable
        // before a map is paid for, and the topic field is where it is fixable.
        // Except the row this onboarding's own last build made: "Tentar de
        // novo" after a stream that died re-submits the same topic, and it is
        // in the library already because `createTopic` put it there.
        let retrying = store.library.first { $0.subject == topic }
        guard retrying == nil || retrying?.id == store.topicId else {
            message = String(localized: "Você já tem um mapa de \(topic). Abra-o em Seus mapas, ou escolha outro nome.")
            return
        }
        form.topic = topic
        let joining = continentId ?? retrying?.continent?.id
        let (essentials, isScoped) = (scoped.essentials, scoped.set)
        continentId = nil
        scoped = (false, false)
        // A re-submit (or a picked scope) starts a second stream: cancelling
        // the first is what stops its concepts landing on the new map.
        stopBuilding()
        stage = .building
        graph = ConceptGraph()
        states = [:]
        scopes = []
        message = ""
        committed = false

        build = Task { [form] in
            // Dropped and made again rather than upserted: the upsert would come
            // back as not created here, and a retry that fails too would then
            // leave an empty topic on the dashboard.
            if retrying != nil { await store.abandonTopic() }
            // The topic row is created before the map is generated, because
            // what the server generates behind it needs somewhere to be filed.
            // Every exit below that produces no map deletes the row again.
            await store.createTopic(form, continentId: joining)
            let opened = ContinuousClock.now
            do {
                for try await event in await store.api.curriculum(
                    form, scoped: isScoped && !essentials, essentials: essentials
                ) {
                    switch event {
                    case .nodes(let nodes):
                        graph = graphFromMapNodes(nodes)
                        states = initialStates(graph)
                    case .scopes(let offers):
                        // Too broad for one map: back to the welcome screen with
                        // parts to pick from, and "Só ir".
                        scopes = offers
                        stage = .welcome
                        await store.abandonTopic()
                        return
                    }
                }
            } catch {
                message = ErrorCopy.sentence(for: error, doing: String(localized: "montar seu mapa"))
                guard graph.nodes.count >= Self.mapMinimum else {
                    stage = .welcome
                    await store.abandonTopic()
                    return
                }
            }
            guard !Task.isCancelled else { return }
            guard graph.nodes.count >= Self.mapMinimum else {
                message = String(localized: "Seu mapa não ficou pronto. Tente de novo.")
                stage = .welcome
                await store.abandonTopic()
                return
            }
            // What the server stamped from the map's header.
            await store.reloadAxes()
            let left = Self.buildFloor - opened.duration(to: .now)
            if left > .zero { try? await Task.sleep(for: left) }
            guard !Task.isCancelled else { return }
            // No placement: the map is the product, opened as soon as it lands.
            finish()
        }
    }

    /// A picked offer seeds a continent named after the broad topic: the pick
    /// is built now, the other offers wait on it as uncharted land
    /// (`chartFrom` in `useContinents.ts`).
    public func pick(_ scope: AtlasAPI.ScopeOffer) {
        // A double tap made two continents: `scopes` only clears after the await.
        guard !charting, !scopes.isEmpty else { return }
        charting = true
        let offers = scopes
        Task {
            defer { charting = false }
            do {
                let continent = try await store.createContinent(name: normalizedTopic(form.topic), scopes: offers)
                buildScoped(scope.label, into: continent.id, essentials: false)
            } catch {
                message = ErrorCopy.sentence(for: error, doing: String(localized: "criar o continente"))
            }
        }
    }

    /// "Só ir": the same broad topic, as one map of its essential four.
    public func justGo() { buildScoped(normalizedTopic(form.topic), into: nil, essentials: true) }

    private func buildScoped(_ label: String, into continent: String?, essentials: Bool) {
        form.topic = label
        continentId = continent
        scoped = (essentials, true)
        scopes = []
        buildMap()
    }

    /// Commit the run: the map, in one write. The one write that ends
    /// onboarding.
    public func finish() {
        guard !committed else { return }
        // `RootView` switches on `graph.nodes.isEmpty` as a *transition*, so an
        // empty commit leaves onboarding parked with every button a no-op.
        guard graph.nodes.count >= Self.mapMinimum else {
            message = String(localized: "Seu mapa não ficou pronto. Tente de novo.")
            stage = .welcome
            stopBuilding()
            return
        }
        stopBuilding()
        committed = true
        store.graph = graph
        store.states = states
        store.phasesDone = [:]
        store.shakyReasons = [:]
        // Normalised, because `subject` is half the row's primary key and the
        // web app writes `form.topic.trim()`.
        store.subject = normalizedTopic(form.topic)
        store.interests = form.interests
        store.dailyTarget = form.target
        // A fresh map is generated in the interface language, so this is the one
        // moment the run's content language is known for certain.
        store.language = AtlasAPI.language
    }

    private func stopBuilding() { build?.cancel() }
}
