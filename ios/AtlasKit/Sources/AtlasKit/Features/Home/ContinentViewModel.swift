import Observation
import SwiftUI

/// One continent: its member maps with how much of each is mastered and how
/// many cards each has due, and the scopes it was charted from that no member
/// covers yet (`ContinentView` in `useContinents.ts`). Derived from the maps,
/// never stored — a continent travels inside each member topic.
struct ContinentGroup: Identifiable {
    struct Member: Identifiable {
        let map: AtlasRun
        let pct: Int
        let due: Int
        var id: String { map.id }
    }

    let continent: Continent
    let members: [Member]
    let uncharted: [AtlasAPI.ScopeOffer]
    var id: String { continent.id }

    /// The members' mastery, averaged.
    var mean: Int { members.isEmpty ? 0 : members.reduce(0) { $0 + $1.pct } / members.count }

    @MainActor
    static func all(in store: AtlasStore) -> [ContinentGroup] {
        let same = { (a: String, b: String) in
            a.trimmingCharacters(in: .whitespaces).lowercased() == b.trimmingCharacters(in: .whitespaces).lowercased()
        }
        return Dictionary(grouping: store.maps.filter { $0.continent != nil }) { $0.continent!.id }
            .values
            .map { maps in
                let continent = maps[0].continent!
                return ContinentGroup(
                    continent: continent,
                    members: maps.map { map in
                        // The open map's cards move mid-session, before any save lands.
                        let open = map.id == store.topicId
                        return Member(map: map, pct: Int((map.mastered * 100).rounded()),
                                      due: open ? store.dueCount : AtlasStore.due(map.cards))
                    },
                    uncharted: continent.scopes.filter { scope in !maps.contains { same($0.subject, scope.label) } }
                )
            }
            .sorted { $0.continent.name.localizedCompare($1.continent.name) == .orderedAscending }
    }
}

/// A continent (`ContinentScreen` at phone width): its maps as a pinboard of
/// scraps, its uncharted land, the slot to add a map, and the way to dissolve
/// it. Every write is one call; the store regroups the library when it lands.
@Observable
@MainActor
final class ContinentViewModel {
    private let store: AtlasStore
    let id: String

    init(store: AtlasStore, id: String) {
        self.store = store
        self.id = id
    }

    /// Nil once the continent is gone — dissolved, or its last map taken out.
    var group: ContinentGroup? { ContinentGroup.all(in: store).first { $0.id == id } }

    /// Maps in no continent — what "Adicionar um mapa" chooses from.
    var loose: [AtlasRun] { store.maps.filter { $0.continent == nil } }

    /// The member owing the most — the mini deck opens it.
    var top: ContinentGroup.Member? { group?.members.max { $0.due < $1.due } }
    var due: Int { group?.members.reduce(0) { $0 + $1.due } ?? 0 }

    func dueLine(_ n: Int) -> String {
        n == 1 ? String(localized: "1 cartão vencido") : String(localized: "\(n) cartões vencidos")
    }

    private(set) var busy = false
    var dissolving = false

    /// The map a tap is opening — switching is a round trip.
    private(set) var switching: String?

    func enter(_ map: AtlasRun) async {
        guard switching == nil else { return }
        switching = map.id
        defer { switching = nil }
        await store.switchTo(map)
    }

    func join(_ map: AtlasRun) async {
        guard let continent = group?.continent else { return }
        await write(String(localized: "mover esse mapa")) { try await self.store.move(map.id, to: continent) }
    }

    func leave(_ map: AtlasRun) async {
        await write(String(localized: "mover esse mapa")) { try await self.store.move(map.id, to: nil) }
    }

    /// Build an uncharted scope into this continent: the store clears the open
    /// run, and the fresh onboarding picks the scope up and builds it.
    func chart(_ scope: AtlasAPI.ScopeOffer) async {
        store.charting = (scope.label, id)
        await store.newMap()
    }

    func dissolve() async {
        await write(String(localized: "desfazer o continente")) { try await self.store.dissolveContinent(self.id) }
    }

    private func write(_ doing: String, _ op: () async throws -> Void) async {
        busy = true
        defer { busy = false }
        do { try await op() } catch { store.say(ErrorCopy.sentence(for: error, doing: doing)) }
    }
}
