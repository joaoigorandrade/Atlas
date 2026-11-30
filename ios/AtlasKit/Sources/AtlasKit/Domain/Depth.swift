import Foundation

// Deeper levels — the port of `lib/curriculum/depth.ts`. A concept the map gave
// levels (II, III) offers them once it is learned. A level is a hidden node
// beside its base (`<base>~2`), so every phase, ledger and card works on it
// unchanged; what makes it bonus is that no total counts it (`isCore`). On the
// map it is the base city's relief growing, never a new dot.

/// The base concept a level node belongs to (`foo~2` → `foo`); itself for a
/// base. Map ids are kebab slugs, so `~` never occurs in one.
public func baseIdOf(_ id: String) -> String {
    String(id.split(separator: "~", maxSplits: 1, omittingEmptySubsequences: false).first ?? Substring(id))
}

/// The week a spawned node is stamped with — `SPAWN_WEEK` in `replan.ts`.
public let spawnWeek = 4

/// Go one level deeper: hang the next level of `fromId`'s base under `fromId`
/// on a solid edge, so the frontier derivation lights it and every phase works
/// on it unchanged. Allowed only once `fromId` is mastered and its base has a
/// spec for the next level. Idempotent: an already-spawned level comes back as
/// it is. Mirrors `spawnDepth`.
public func spawnDepth(_ graph: ConceptGraph, _ states: StateMap, from fromId: String)
    -> (graph: ConceptGraph, node: ConceptNode)?
{
    let index = graph.byId
    guard let from = index[fromId], let base = index[baseIdOf(fromId)] else { return nil }
    let level = (from.depth ?? 1) + 1
    guard let specs = base.deeper, level - 2 < specs.count, states[fromId] == .mastered else { return nil }
    let spec = specs[level - 2]
    let id = "\(base.id)~\(level)"
    if let existing = index[id] { return (graph, existing) }
    let steps = NodeDifficulty.allCases
    let at = steps.firstIndex(of: from.difficulty ?? .medium) ?? 1
    let node = ConceptNode(
        id: id, label: spec.label, summary: spec.summary, state: .unknown,
        g: from.g, week: spawnWeek, x: from.x, y: from.y,
        kind: base.kind ?? .concept, domain: base.domain, phasePlan: ladder,
        importance: base.importance, difficulty: steps[min(at + 1, steps.count - 1)],
        depth: level
    )
    var next = graph
    next.nodes.append(node)
    next.edges.append(ConceptEdge(fromId, id))
    return (next, node)
}

/// A base node's levels, I first: the node itself, then each spec's spawned
/// node or `nil` while it has not been reached. Empty for a node without
/// levels. Mirrors `levelsOf`.
public func levelsOf(_ graph: ConceptGraph, _ base: ConceptNode) -> [ConceptNode?] {
    guard let deeper = base.deeper, !deeper.isEmpty, base.isCore else { return [] }
    let index = graph.byId
    return [base] + deeper.indices.map { index["\(base.id)~\($0 + 2)"] }
}

/// A map's headline numbers over the map proper: a deeper level is bonus and
/// moves none of them. Mirrors `mapProgress`.
public func mapProgress(_ graph: ConceptGraph, _ states: StateMap, display: [String: NodeState]? = nil)
    -> (mastered: Int, masteryPct: Int, frontierTotal: Int)
{
    let shown = display ?? displayStates(states, graph)
    let nodes = graph.nodes.filter(\.isCore)
    let mastered = nodes.count { states[$0.id] == .mastered }
    let pct = nodes.isEmpty ? 0 : Int((Double(mastered) / Double(nodes.count) * 100).rounded())
    return (mastered, pct, nodes.count { shown[$0.id] == .frontier })
}
