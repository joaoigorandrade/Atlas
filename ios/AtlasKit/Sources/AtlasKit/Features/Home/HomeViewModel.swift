import Observation
import SwiftUI

/// "Início" holds no state of its own — every number on it is a reading of the
/// store. This is where those readings are computed, so `body` renders strings
/// instead of deriving them.
@Observable
@MainActor
final class HomeViewModel {
    private let store: AtlasStore

    init(store: AtlasStore) { self.store = store }

    /// Home is the other door into Review, and it used to be the cold one:
    /// only the map warmed the card draft, so opening Review from here meant
    /// watching it be written. A run whose nodes are all covered returns from
    /// this immediately.
    func warm() { store.warmRetain() }

    /// "Bom dia, Ana" — the web's hours (night runs to five), and the name
    /// dropped when the address it comes from has a digit in it.
    var greeting: String {
        let hour = Calendar.current.component(.hour, from: .now)
        let hello = hour < 5 || hour >= 18 ? String(localized: "Boa noite")
            : hour < 12 ? String(localized: "Bom dia") : String(localized: "Boa tarde")
        let name = ProfileViewModel.displayName(store.session?.email ?? "")
        return name.isEmpty || name.contains(where: \.isNumber) ? hello : "\(hello), \(name)"
    }

    /// The dashboard's folio on a phone: Hoje, Mapas, Continentes.
    var folio = 0

    var today: String { Date.now.formatted(.dateTime.weekday(.wide).day().month(.wide)) }

    // MARK: - Revisão de hoje

    /// The open map's cards due now (`queue.cards`, `dealableCount`) — the
    /// deck Review deals. No budget: the daily minutes are a target, not a cut.
    var due: Int { store.dueCount }

    /// Under the deck's count: what it counts, or why there is none. The web
    /// says "Fila limpa ✓" once the day's target is met; the device keeps no
    /// such flag, so an empty queue says what is waiting instead.
    var deckCaption: String {
        if due == 1 { return String(localized: "cartão pendente") }
        if due > 1 { return String(localized: "cartões pendentes") }
        let fresh = store.freshConcepts
        return fresh > 0 ? String(localized: "\(fresh) conceitos aguardam a primeira revisão")
            : String(localized: "Nada pendente ainda")
    }

    // MARK: - Sua fronteira

    /// The next concept the learner is ready for (`frontierConcept`).
    var frontierTitle: String { store.frontier.first?.label ?? String(localized: "Tudo em dia") }

    var frontierBody: String {
        store.frontier.isEmpty
            ? String(localized: "Todo conceito em \(subject) já foi aprendido ou está em andamento.")
            : String(localized: "O próximo conceito que você está pronto para aprender em \(subject).")
    }

    var subject: String { store.subject }
    var streak: Int { store.streak }
    var email: String? { store.session?.email }

    // MARK: - Seus mapas

    /// Every saved map, freshest first. The open one is in here, answered from
    /// live state — see `AtlasStore.maps`.
    var maps: [AtlasRun] { store.maps }

    /// Today across every map (W4.6) — only worth a list once there are two.
    var dayPlan: [DayItem] { maps.count > 1 ? dailyPlan(maps, targetMinutes: store.dailyTarget) : [] }

    /// One day item as a line: what is due, and what opens next.
    func line(_ item: DayItem) -> String {
        var parts: [String] = []
        if item.due > 0 {
            parts.append(item.due == 1 ? String(localized: "1 cartão vencido")
                                       : String(localized: "\(item.due) cartões vencidos"))
        }
        if let phase = item.nextPhase, let label = item.nextLabel {
            parts.append(String(localized: "\(phase.label) em \(label)"))
        }
        return parts.joined(separator: " · ")
    }
    func isOpen(_ map: AtlasRun) -> Bool { map.subject == store.subject }

    /// A map card's kicker: how many core concepts it holds.
    func goalLabel(_ map: AtlasRun) -> String {
        String(localized: "\(map.graph.nodes.count(where: \.isCore)) conceitos")
    }

    /// The map a tap is opening. Switching is a round trip, and a card that
    /// did nothing for two seconds read as a dropped tap.
    private(set) var switching: String?

    /// Tapping a card. The open map is already on screen, so this only has work
    /// to do for the others — the view decides where to go afterwards.
    func open(_ map: AtlasRun) async {
        guard switching == nil else { return }
        switching = map.id
        defer { switching = nil }
        await store.switchTo(map)
    }

    // MARK: - Seus continentes

    var continents: [ContinentGroup] { ContinentGroup.all(in: store) }

    /// Maps in no continent — the "Seus mapas" grid, and what founding picks
    /// from. A map in a continent is reached through its continent.
    var looseMaps: [AtlasRun] { maps.filter { $0.continent == nil } }

    /// How many maps a continent's scrap lists — the web's narrow plate.
    static let plateRows = 3

    /// Under a scrap's rows: the maps it did not list, and its uncharted land.
    func plateTail(_ group: ContinentGroup) -> String? {
        var parts: [String] = []
        let more = group.members.count - Self.plateRows
        if more > 0 { parts.append(String(localized: "+\(more) mapas")) }
        if !group.uncharted.isEmpty { parts.append(String(localized: "✦ \(group.uncharted.count) inexplorados")) }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    /// `hasShelf`: a learner with one map has no use for the continents folio.
    var hasShelf: Bool { !continents.isEmpty || looseMaps.count >= 2 }

    /// "+ Novo continente": a name, and at least two loose maps to gather.
    var founding = false
    var foundName = ""
    private(set) var picked: [String] = []
    private(set) var busy = false

    var canFound: Bool {
        !foundName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && picked.count >= 2 && !busy
    }

    func togglePick(_ map: AtlasRun) {
        if let i = picked.firstIndex(of: map.id) { picked.remove(at: i) } else { picked.append(map.id) }
    }

    func closeFounding() {
        founding = false
        foundName = ""
        picked = []
    }

    func found() async {
        let name = foundName.trimmingCharacters(in: .whitespacesAndNewlines)
        let ids = picked
        closeFounding()
        busy = true
        defer { busy = false }
        do { _ = try await store.createContinent(name: name, topicIds: ids) } catch {
            store.say(ErrorCopy.sentence(for: error, doing: String(localized: "criar o continente")))
        }
    }

    // MARK: - Excluir um mapa

    /// The card the learner is being asked about.
    private(set) var pendingDelete: AtlasRun?
    /// The same subject again, held where the alert cannot take it back:
    /// dismissing clears `pendingDelete` through the binding, and SwiftUI does
    /// that *before* the confirmed button's task gets to run — which is exactly
    /// how "Excluir" used to delete nothing at all.
    private var confirmed = ""

    func askToDelete(_ map: AtlasRun) {
        pendingDelete = map
        confirmed = map.id
        confirmedSubject = map.subject
    }

    func cancelDelete() {
        pendingDelete = nil
        confirmed = ""
    }

    var isConfirmingDelete: Binding<Bool> {
        Binding(get: { self.pendingDelete != nil }, set: { if !$0 { self.pendingDelete = nil } })
    }

    /// Named while the alert still has the card. `confirmed` is an id, which
    /// is not something to show a learner, so the subject is held beside it.
    private var confirmedSubject = ""

    var deleteAsk: String {
        String(localized: "Excluir “\(pendingDelete?.subject ?? confirmedSubject)”?")
    }

    /// Confirmed. Deleting the open map clears the live run, which is what puts
    /// the shell back on onboarding when it was the last one — the store does
    /// all of that; this only speaks the failure.
    func delete() async {
        let id = confirmed
        guard !id.isEmpty else { return }
        cancelDelete()
        do {
            try await store.deleteMap(id)
        } catch {
            store.say(ErrorCopy.sentence(for: error, doing: String(localized: "excluir esse mapa")))
        }
    }

    /// "+ Novo mapa". The store flushes and clears the open run, which is what
    /// puts the shell on onboarding; nothing is deleted.
    func newMap() async {
        await store.newMap()
    }
}
