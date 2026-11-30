// The domain axis: what settles a claim in this corner of the world. The port
// of `lib/curriculum/domains.ts`.
//
// `NodeKind` says what the learner must be able to *do* — tell instances apart,
// run a sequence, predict what changes. It deliberately does not say what
// subject the node belongs to, and it structurally cannot: "settle it by
// deriving it" and "settle it by reading the source in context" are not two
// kinds of doing, they are two kinds of *warrant*. That is this axis.
//
// The two are orthogonal almost everywhere — a `procedure` exists in every
// domain — which is why this is a second field rather than more `NodeKind`
// cases. `general` behaves exactly as the pre-domain engine did.

/// What settles a claim here.
///
/// The discriminator is the *warrant*, never the subject: history and religion
/// are both `interpretive` because their epistemics are identical — a text, a
/// context, a contested reading, provenance that matters.
///
/// `performative` and `craft` split on one question: **can the app observe the
/// production?** It can hear a spoken sentence and it cannot see a sofa. That
/// decides whether the app grades the work or debriefs the learner about work
/// it never saw, which is a different ladder and a different gate.
public enum Domain: String, Codable, Sendable, CaseIterable {
    /// Derivation from stated rules. Mathematics, logic, theory.
    case formal
    /// It runs, or it fails. Code, engineering, protocols.
    case executable
    /// Measurement, carrying uncertainty. The sciences, medicine.
    case empirical
    /// A source, read in context, contested. History, religion, law.
    case interpretive
    /// Production under real conditions, which the app can observe. Language.
    case performative
    /// Production the app cannot observe — a physical artifact. Woodwork.
    case craft
    /// No stance. The pre-domain default, and the fallback for anything unclear.
    case general
}

/// A domain off the wire, or `general` for anything this build does not know.
/// Lenient for the same reason `asNodeKind` is: a map built by a newer server
/// must still draw here.
public func asDomain(_ raw: String?) -> Domain {
    Domain(rawValue: raw ?? "") ?? .general
}

/// What settles a claim about this topic, read off the map it produced.
///
/// The port of `topicDomainOf` in `lib/curriculum/domains.ts`. There is no
/// topic-level domain column to read: it was dropped precisely because it could
/// only drift from the nodes it claimed to summarise. The commonest non-general
/// domain among the nodes IS the topic's domain, and a map with none is
/// `general` — which is what a mixed map (an ML course with `formal` and
/// `executable` nodes) should fall back to for a question asked about the whole
/// topic.
public func topicDomainOf(_ nodes: [ConceptNode]) -> Domain {
    var counts: [Domain: Int] = [:]
    var seen: [Domain] = []
    for node in nodes {
        guard let domain = node.domain, domain != .general else { continue }
        if counts[domain] == nil { seen.append(domain) }
        counts[domain, default: 0] += 1
    }
    // Walked in first-seen order, first past the post — the web's `Map`
    // insertion order, so a tie breaks the same way on both clients. The answer
    // reaches the placement's cache key; `allCases` order split a tied map into
    // two rows.
    var best: Domain = .general
    var most = 0
    for domain in seen where (counts[domain] ?? 0) > most {
        best = domain
        most = counts[domain] ?? 0
    }
    return best
}
