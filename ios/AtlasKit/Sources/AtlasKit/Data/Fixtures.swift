import Foundation

/// The demo run behind `ATLAS_FIXTURES=1`, the same flag the web app reads
/// (`lib/fixtureMode.ts`). It exists so the map and the node sheet can be built
/// and looked at before onboarding can produce a real graph — nothing else in
/// the app branches on it.
public enum Fixtures {
    public static var enabled: Bool {
        ProcessInfo.processInfo.environment["ATLAS_FIXTURES"] == "1"
    }

    public static let subject = "Cálculo I"

    /// A finished one-flow map (docs/PLAN-FLOW.md): four concepts, every one
    /// learned, so the mock exam is offered and — passed once — has sealed it.
    /// Limites has been taken one level deeper (`lim~2`, learned), so its city
    /// stands in the hills; Otimização has a level still on offer, so its
    /// drawer shows "Subir de nível". Fixture mode makes no request, so the
    /// phases themselves are not reachable here.
    public static let graph = ConceptGraph(
        nodes: [
            ConceptNode(
                id: "lim", label: "Limites", summary: "O valor de que uma função se aproxima.", g: 0, x: 120, y: 60,
                deeper: [
                    DepthSpec(label: "Limites no infinito", summary: "O que a função faz quando x cresce sem parar."),
                    DepthSpec(label: "Definição ε-δ", summary: "A definição formal: tão perto quanto se queira."),
                ]
            ),
            ConceptNode(id: "der", label: "Derivada", summary: "A taxa de variação instantânea de uma função.", g: 1, x: 120, y: 160),
            ConceptNode(id: "cadeia", label: "Regra da cadeia", summary: "Como derivar uma composição de funções — a regra que transforma f(g(x)) em um produto de duas taxas de variação.", g: 2, x: 60, y: 260, kind: .procedure),
            ConceptNode(
                id: "otim", label: "Otimização", summary: "Achar máximos e mínimos com derivadas.", g: 2, x: 200, y: 260,
                kind: .procedure, difficulty: .hard,
                deeper: [DepthSpec(label: "Otimização com restrições", summary: "Máximos e mínimos presos a uma condição.")]
            ),
            // Level II of Limites, spawned as `spawnDepth` does: hidden beside its
            // base on a solid edge, drawn as the base's relief, never a dot.
            ConceptNode(id: "lim~2", label: "Limites no infinito", summary: "O que a função faz quando x cresce sem parar.",
                        g: 0, week: spawnWeek, x: 120, y: 60, phasePlan: ladder, difficulty: .hard, depth: 2),
        ],
        edges: [
            ConceptEdge("lim", "der"), ConceptEdge("der", "cadeia"), ConceptEdge("der", "otim"),
            ConceptEdge("lim", "lim~2"),
        ]
    )

    /// Stored progress only — `frontier` is never in here, `displayStates`
    /// derives it.
    public static let states: StateMap = [
        "lim": .mastered, "der": .mastered, "cadeia": .mastered, "otim": .mastered, "lim~2": .mastered,
    ]

    /// The phase ledger behind those states — the record they are *derived*
    /// from. Every node has walked the whole ladder.
    public static let phasesDone: PhasesDoneMap = {
        let gates = planGates(ladder)
        return Dictionary(uniqueKeysWithValues: states.keys.map { ($0, gates) })
    }()

    /// One paper sat and passed — the exam that sealed the map.
    static let exam = ExamSave(attempts: [
        ExamAttempt(
            id: "paper-fixture", at: "2026-11-28T10:00:00Z", count: 10, difficulty: .medium,
            correct: 8, total: 10, pct: 80,
            byConcept: [
                ExamConceptScore(nodeId: "otim", correct: 1, total: 2),
                ExamConceptScore(nodeId: "cadeia", correct: 2, total: 3),
                ExamConceptScore(nodeId: "der", correct: 3, total: 3),
                ExamConceptScore(nodeId: "lim", correct: 2, total: 2),
            ]
        ),
    ])

    /// A deck due right now, so screens 19 and 20 are reachable without a
    /// generation — fixture mode makes no request.
    static let cards: [ReviewCard] = [
        ReviewCard(
            id: "f-lim", type: .recall, source: "de Consume", node: "lim",
            cloze: ["Um limite existe quando os limites laterais ", " no mesmo ponto."],
            answer: "coincidem", front: nil, back: "…coincidem — o da esquerda e o da direita dão o mesmo valor.",
            reExplain: "Se os dois lados discordam, não há um valor único de que a função se aproxime.",
            fsrs: ["again": "<1 d", "hard": "1 d", "good": "3 d", "easy": "6 d"]
        ),
        ReviewCard(
            id: "f-der", type: .why, source: "do seu Explain", node: "der",
            cloze: nil, answer: nil, front: "Por que a derivada é um limite?",
            back: "Porque é a inclinação da secante quando os dois pontos se aproximam sem parar.",
            reExplain: "A tangente é o limite das secantes.",
            fsrs: ["again": "<1 d", "hard": "1 d", "good": "3 d", "easy": "6 d"]
        ),
    ]

    /// Two readings — one honest, one bravado — so the curve has a shape.
    static let calib: [CalibSample] = [
        CalibSample(id: "der", felt: 85, real: 40),
        CalibSample(id: "lim", felt: 55, real: 80),
        CalibSample(id: "cadeia", felt: 78, real: 74),
    ]

    /// A session that never leaves the device: fixture mode draws local content
    /// and makes no request, so there is no token to be honest about.
    static let session = AuthSession(
        accessToken: "", refreshToken: "",
        expiresAt: .distantFuture, email: "fixtures@atlas.local"
    )
}
