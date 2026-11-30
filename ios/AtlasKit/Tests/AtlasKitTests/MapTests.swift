import Foundation
import Testing
@testable import AtlasKit

/// The layout's own arithmetic, and it is silent when wrong: a bad depth draws
/// a plausible-looking map with concepts on levels their prerequisites have not
/// reached yet, and a dropped edge simply isn't there.
@Test func levelsAreTheLongestPathAndHoldEverythingAtThatDepthSideBySide() {
    let graph = ConceptGraph(
        nodes: [
            ConceptNode(id: "a", label: "A", x: 10),
            ConceptNode(id: "b", label: "B", x: 90),
            ConceptNode(id: "c", label: "C", x: 40),
            ConceptNode(id: "d", label: "D", x: 60),
        ],
        // `d` waits on `a` (a root) and on `c` (two levels down), so the
        // longest path — not the shortest, and not the first one found — is
        // what puts it below both.
        edges: [ConceptEdge("a", "c"), ConceptEdge("c", "d"), ConceptEdge("a", "d"),
                ConceptEdge("b", "d", dashed: true)]
    )
    let map = TrailMap(graph, width: 390)

    // `a` and `b` are both roots and share the top level, left to right by x.
    #expect(map.levels.map { $0.map(\.id) } == [["a", "b"], ["c"], ["d"]])
    #expect(map.levels[0][0].at.x < map.levels[0][1].at.x)
    #expect(map.levels[0][0].at.y < map.levels[1][0].at.y)
    // A dashed edge hangs a gap off its parent and unlocks nothing, so it never
    // pushes `d` below `b`; it is still drawn.
    #expect(map.links.count == 4)
    #expect(map.links.filter(\.dashed).map(\.into) == ["d"])
}

/// A map that closes a loop must not hang the tab.
@Test func aCycleStopsInsteadOfRecurringForever() {
    let graph = ConceptGraph(
        nodes: [ConceptNode(id: "a", label: "A"), ConceptNode(id: "b", label: "B")],
        edges: [ConceptEdge("a", "b"), ConceptEdge("b", "a")]
    )
    #expect(TrailMap(graph, width: 390).placed.count == 2)
}

/// A level wider than the phone wraps onto the next band rather than running
/// off the side — the map only ever scrolls one way at its own size.
@Test func aWideLevelWrapsOntoMoreBands() {
    let graph = ConceptGraph(nodes: (0..<6).map { ConceptNode(id: "n\($0)", label: "N", x: Double($0)) })
    let map = TrailMap(graph, width: 390)
    #expect(map.levels.count == 2)
    #expect(map.levels.allSatisfy { $0.count <= Int(390 / TrailMap.slot) })
    #expect(map.size.width == 390)
    #expect(map.placed.count == 6)
    #expect(map.placed.allSatisfy { $0.at.x > 0 && $0.at.x < map.size.width })
}

@MainActor
@Test func theModelRebuildsTheLayoutOnlyWhenTheGraphOrTheWidthChanges() {
    let model = MapViewModel()
    let graph = ConceptGraph(nodes: [ConceptNode(id: "a", label: "A")])
    let first = model.trail(graph, width: 390)
    #expect(model.trail(graph, width: 390) == first)
    // A node landing mid-stream is a different graph and must not be cached over.
    var grown = graph
    grown.nodes.append(ConceptNode(id: "b", label: "B"))
    #expect(model.trail(grown, width: 390).placed.map(\.id) == ["a", "b"])
}

/// `fitting` still draws the map assembling behind onboarding.
@Test func fittingCentresTheWholeGraph() {
    let graph = ConceptGraph(nodes: [
        ConceptNode(id: "a", label: "A", x: 60, y: 60),
        ConceptNode(id: "b", label: "B", x: 260, y: 360),
    ])
    let size = CGSize(width: 390, height: 500)
    let fit = MapTransform.fitting(graph, in: size)
    let a = fit.place(graph.nodes[0]), b = fit.place(graph.nodes[1])
    for point in [a, b] {
        #expect(point.x > 0 && point.x < size.width)
        #expect(point.y > 0 && point.y < size.height)
    }
    // Centred: the margins on both sides match.
    #expect(abs(a.x - (size.width - b.x)) < 0.5)
    #expect(abs(a.y - (size.height - b.y)) < 0.5)
}

/// The fixture run is the finished map the exam invite, the levels and the
/// seal are looked at through — if it stops being finished, none of them show.
@Test func fixtureRunIsAFinishedMapWithALevelOnOffer() {
    let graph = Fixtures.graph
    #expect(graph.core.nodes.count == 4)
    #expect(mapFinished(graph, Fixtures.states))
    #expect(Fixtures.exam.attempts.contains { $0.pct >= examPassPct })
    // Limites climbed one level, so it stands in the hills; Otimização's
    // level II is still unreached, which is what the drawer offers.
    let lim = graph.nodes.first { $0.id == "lim" }!, otim = graph.nodes.first { $0.id == "otim" }!
    #expect(reliefOf(lim, graph, Fixtures.states) == .medium)
    #expect(levelsOf(graph, otim).map { $0?.id } == ["otim", nil])
    #expect(spawnDepth(graph, Fixtures.states, from: "otim")?.node.id == "otim~2")
}

/// A level is relief, never a dot: the trail draws the map proper only, and a
/// base climbs one step per deeper level learned.
@Test func levelsGrowTheirBaseReliefInsteadOfAddingCities() {
    let base = ConceptNode(id: "a", label: "A", difficulty: .hard,
                           deeper: [DepthSpec(label: "A2", summary: ""), DepthSpec(label: "A3", summary: "")])
    var graph = ConceptGraph(nodes: [base])
    #expect(reliefOf(base, graph, [:]) == .easy)
    graph = spawnDepth(graph, ["a": .mastered], from: "a")!.graph
    #expect(TrailMap(graph.core, width: 390).placed.map(\.id) == ["a"])
    #expect(reliefOf(base, graph, ["a": .mastered]) == .easy)
    #expect(reliefOf(base, graph, ["a": .mastered, "a~2": .mastered]) == .medium)
    graph = spawnDepth(graph, ["a~2": .mastered], from: "a~2")!.graph
    #expect(reliefOf(base, graph, ["a~2": .mastered, "a~3": .mastered]) == .hard)
    // A concept without levels keeps its own difficulty.
    let plain = ConceptNode(id: "b", label: "B", difficulty: .hard)
    #expect(reliefOf(plain, ConceptGraph(nodes: [plain]), [:]) == .hard)
}

/// The edge index moved out of the renderer, so the drop-a-dangling-edge rule
/// moved with it — and it is silent when wrong: an edge to a node that isn't
/// there would draw from the origin, or trap.
@Test func preparingResolvesEdgesOnceAndDropsDanglingOnes() {
    let graph = ConceptGraph(
        nodes: [ConceptNode(id: "a", label: "A"), ConceptNode(id: "b", label: "B")],
        edges: [ConceptEdge("a", "b"), ConceptEdge("a", "ghost"), ConceptEdge("b", "a", dashed: true)]
    )
    let prepared = PreparedGraph(graph)
    #expect(prepared.links.count == 2)
    #expect(prepared.links.map(\.into) == ["b", "a"])
    #expect(prepared.links.map(\.dashed) == [false, true])
}



/// The atlas under the trail, and it is silent when wrong: a city off its land
/// floats in open sea, and a country whose name found no room goes unnamed.
@Test func theAtlasRaisesLandUnderEveryCityAndNamesItsCountries() async throws {
    let nodes = (0..<15).map { ConceptNode(id: "n\($0)", label: "Conceito \($0)") }
    let edges = (1..<15).map { ConceptEdge("n\(($0 - 1) / 2)", "n\($0)") }
    let map = TrailMap(ConceptGraph(nodes: nodes, edges: edges), width: 390)
    // Fifteen concepts make three countries of about five, each big enough to
    // be named after its capital.
    #expect(Set(map.country.values).count == 3)
    #expect(map.names.count == 3)

    let bake = try #require(await AtlasTerrain.paint(AtlasInput(map, display: [:], dark: false)))
    let res = AtlasTerrain.resolution(for: map.size)
    let pixels = try #require(bake.land.dataProvider?.data as Data?)
    for city in map.placed {
        let i = Int(city.at.x * res), j = Int(city.at.y * res)
        #expect(pixels[(j * bake.land.width + i) * 4 + 3] > 200, "\(city.id) stands in open sea")
    }
    #expect(!bake.spots.isEmpty)
}
