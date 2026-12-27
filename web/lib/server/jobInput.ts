// The request vocabulary: what `/api/generate` accepts, and the normalization
// every job's inputs go through before they are hashed into a cache key.
//
// Split from `job.ts` because the two halves change for different reasons. A
// new input cap, a tighter label bound, a second axis on a node is a change to
// what a request *is*; a new kind is a change to what is *done* with one. This
// half is also the part that must never drift quietly, since every value in it
// moves cache addresses when it changes.

import { type CacheableKind } from "@/lib/server/contentCache";
import {
  asDifficulty,
  asDomain,
  asImportance,
  asNodeKind,
  cellOf,
  type Cell,
  type Domain,
  type GoalKind,
  type NodeDifficulty,
  type NodeImportance,
  type NodeKind,
  type Spine,
  type SpineDigest,
  type SpineItem,
} from "@/lib/curriculum";
import { DEFAULT_CELL } from "@/lib/server/generate/cellNote";
import type { Language } from "@/lib/i18n";

export type GenerateKind =
  CacheableKind | "judge" | "diagnosticQuestion" | "passage" | "exam" | "cardExplain";

export interface GenerateBody {
  kind: GenerateKind;
  /** A build from a client that warms its own frontier the moment the map
   *  lands (the web): the post-build warm would generate the same readings
   *  alongside it. Never a key input. */
  clientWarms?: boolean;
  /** The learner's chosen UI language — content comes back in it too.
   *  Defaults to "en" when absent (older clients, or judge calls that predate
   *  this field). Part of the cache key, so en/pt-BR generations never
   *  collide (see contentCache.ts VERSION). */
  language?: Language;
  topic?: string;
  goal?: GoalKind;
  paretoPct?: number;
  interests?: string;
  outline?: string;
  /** The topic is a scope the learner already picked, so the map prompt must
   *  build rather than offer to scope again (#30). Part of the cache key, and
   *  omitted unless true so ordinary builds keep their existing rows. */
  scoped?: boolean;
  /** "Só ir": a too-broad topic taken whole, as its essential four. */
  essentials?: boolean;
  /** Where the route files the result — never part of a cache key. `variant`
   *  separates two payloads of one kind on one node (section + lens). */
  topicId?: string;
  nodeId?: string;
  variant?: string;
  nodeLabel?: string;
  /** What kind of thing the concept is — it changes how a phase is written
   *  (`kindNote`), so it is part of the cache key. Omitted when `concept`,
   *  which is what every node was before kinds existed: every row already in
   *  `content_cache` keeps its address and no VERSION bump is owed. */
  nodeKind?: NodeKind;
  /** What settles a claim about it — see `nodeAxes`. */
  domain?: Domain;
  /** The node's importance and difficulty. Set by the server alone
   *  (`withNodeCell`, from the stored row) — whatever a client sends is
   *  dropped, so the phone and the browser can never key a pass differently. */
  importance?: NodeImportance;
  nodeDifficulty?: NodeDifficulty;
  prereqLabels?: string[];
  /** The map around the concept — see `boundary` / `boundaryNote`. */
  priorLabels?: string[];
  laterLabels?: string[];
  /** What the other maps of this topic's continent teach. Set by the server
   *  alone (`withTopicAxes`) — whatever a client sends is dropped. */
  neighbours?: string[];
  /** Topic-level axes, set by the server alone (`withTopicAxes`): the
   *  language a language map teaches (W1.1), the learner's country on a
   *  jurisdictional topic (W2.5), the chosen lens (W2.6), the map's shape
   *  (W9.1), and the target (W5.1). Omitted from every key when unset. */
  targetLanguage?: string;
  locale?: string;
  readingLens?: string;
  shape?: string;
  target?: { kind: string; text: string; date?: string };
  /** The topic is a quick look ("glance"): the passes answer its question. */
  quickLook?: boolean;
  /** continentLinks: the continent's maps, each with its concept labels. */
  maps?: Array<{ subject?: unknown; labels?: unknown }>;
  // model fields — the section a lens was opened over, as it is on screen
  // (`kicker` is shared with the passage fields below)
  lens?: string;
  sectionBody?: string[];
  takeaway?: string;
  masteredLabels?: string[];
  pool?: Array<{ id: string; label: string }>;
  /** The exam's per-concept spine items. Set by the server alone
   *  (`withSpines`, from the topic's own `node_content`) — a client's is dropped. */
  spines?: Record<string, SpineItem[]>;
  /** This concept's own spine, and what the concepts before it (and its
   *  continent's other maps) taught. Set by the server alone (`withSpine`) for
   *  consume, explain and perform — a client's is dropped. Both are key inputs. */
  spine?: Spine;
  digests?: SpineDigest[];
  /** retain: each node may carry its `spine`, stamped the same way. */
  nodes?: Array<{ id: string; label: string; state: string; spine?: Spine }>;
  budgetMin?: number;
  /** The caller reads NDJSON frames. Only kinds the phone also reads whole
   *  (retain) look at it; never a key input. */
  stream?: boolean;
  // diagnosticQuestion fields (`difficulty` is the exam's too)
  difficulty?: string;
  /** exam: how many questions the paper has (`EXAM_SIZES`). */
  count?: number;
  index?: number;
  /** Background warm: the client is filling its cache, nobody is waiting. */
  prefetch?: boolean;
  /** crucible: which time through this concept's transfer test this is. 0 (or
   *  absent) is the first pass and keys exactly as it always did; a redo sends
   *  1, 2, … and gets a problem in a different domain rather than the one the
   *  learner has already solved. Part of the cache key, and omitted when 0 so
   *  rows written before it keep their address. */
  rerun?: number;
  /** perform: the lesson this learner actually read for the node, as text. Set
   *  by the server alone (`withNodeCell`, from their `consume` row) — the run
   *  is written against it, so it is keyed on, the way `model` keys on its
   *  section. Absent before the lesson exists, and that key is unchanged. */
  lesson?: string;
  // passage fields ("ask about this" — the learner's own words about a
  // highlighted stretch of the reading)
  /** The section's kicker — named by the model view and the passage ask alike. */
  kicker?: string;
  section?: string;
  selection?: string;
  // judge fields
  mode?:
    | "socratic"
    | "feynman"
    | "crucible"
    | "choice"
    | "recall"
    | "perform"
    | "steelman"
    | "produce"
    | "connect";
  question?: string;
  options?: string[];
  reference?: string;
  answer?: string;
  /** judge-feynman / judge-recite: the rubric the answer is diffed against. */
  rubric?: Array<{ subPoint: string; mustConvey: string[] }>;
  /** judge-recall: the card's question side. */
  brief?: string;
  /** cardExplain: the review card's type ("recall" | "why" | "apply"). */
  cardType?: string;
  /** judge-produce: the recognizer's confidence in the weakest span (W1.1). */
  confidence?: number;
  /** judge-perform: the case the run was carried out on, and their drawing. */
  task?: string;
  sketch?: unknown;
  problem?: string;
  hint?: string;
  /** judge-crucible: the learner revealed the reframe before answering. */
  hinted?: boolean;
  /** judge-steelman: the contested question, both positions with their rubrics,
   *  the case the learner wrote for each, and which side they came down on.
   *  `answer` carries the disconfirmer. */
  positions?: Array<{ id: string; label: string; heldBy: string; mustCover: string[] }>;
  cases?: Record<string, string>;
  holds?: string;
  /** judge-produce: the situation, what the turn asked for, and the forms it
   *  exists to elicit. `answer` carries the transcript of what was said. */
  scene?: string;
  cue?: string;
  targetForms?: string[];
}

/** A capped list of clean strings — the shape `recurring`, `sufficient` and
 *  `said` all wanted, written out separately three times before. */
export const strs = (v: unknown, cap: number): string[] | undefined =>
  Array.isArray(v)
    ? v
        .filter((x): x is string => typeof x === "string" && !!x.trim())
        .slice(0, cap)
        .map((x) => x.trim().slice(0, CAPS.freeText))
    : undefined;

// Input caps (#18) — a 100KB "topic" must never reach a prompt.
export const CAPS = {
  topic: 200,
  interests: 200,
  nodeLabel: 120,
  outline: 20_000,
  freeText: 4_000, // learner answers/attempts/explanations
  lesson: 16_000, // a whole consume pass, as text
  listItems: 30,
} as const;

export class BadRequest extends Error {
  // Set explicitly: a subclass inherits `Error.prototype.name`, and
  // `toAtlasError` (lib/errors.ts) matches on it — client code can't import
  // this class to `instanceof` it.
  constructor(message: string) {
    super(message);
    this.name = "BadRequest";
  }
}
export function badRequest(message: string): BadRequest {
  return new BadRequest(message);
}

export const s = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;

/**
 * The map around the concept, as the per-node prompts get it (`boundaryNote`):
 * what earlier concepts already taught, and what later ones own. Part of the
 * cache key on purpose — content written against a different map is different
 * content — and shared across learners, since gap nodes are excluded upstream
 * (`conceptBoundary`). Omitted entirely when empty so a request from before
 * this existed keys to the same row as one on a single-concept map.
 */
export const boundary = (
  body: GenerateBody,
): {
  priorLabels?: string[];
  laterLabels?: string[];
  neighbours?: string[];
} => {
  const priorLabels = labels(body.priorLabels);
  const laterLabels = labels(body.laterLabels);
  return {
    ...(priorLabels.length ? { priorLabels } : {}),
    ...(laterLabels.length ? { laterLabels } : {}),
    ...neighboursAxis(body),
    ...topicAxes(body),
  };
};

/** The continent's other maps (`withTopicAxes`), or nothing outside one —
 *  omitted rather than empty, so a map on its own keys to the row it always
 *  did and no VERSION bump is owed. Each line is a whole map's worth of
 *  labels, so it is capped as free text rather than as a label. */
export const neighboursAxis = (body: GenerateBody): { neighbours?: string[] } => {
  const lines = Array.isArray(body.neighbours)
    ? body.neighbours
        .filter((x): x is string => typeof x === "string" && !!x.trim())
        .slice(0, CAPS.listItems)
        .map((x) => x.slice(0, CAPS.freeText))
    : [];
  return lines.length ? { neighbours: lines } : {};
};

/** The read lesson (`withNodeCell`), or nothing — omitted rather than empty. */
export const lessonAxis = (body: GenerateBody): { lesson?: string } => {
  const lesson = s(body.lesson).slice(0, CAPS.lesson);
  return lesson ? { lesson } : {};
};

/** The axes a node is written on, each omitted when it is the default —
 *  same trick as `boundary`, and for the same reason: `concept` and `general`
 *  produce byte-identical prompts to the engine that predated them, so a plain
 *  node keys to the row it already wrote and no VERSION bump is owed. A node on
 *  a real kind or a real domain gets a different prompt, and correctly misses
 *  into a new key. */
/** The topic-level axes as a cache key sees them: present only when set, so
 *  a topic without one keys to the row it always did (W0.4). */
export const topicAxes = (body: GenerateBody) => {
  const t = body.target;
  return {
    ...(body.targetLanguage
      ? { targetLanguage: s(body.targetLanguage).slice(0, 12) }
      : {}),
    ...(body.locale ? { locale: s(body.locale).slice(0, 8) } : {}),
    ...(body.readingLens ? { readingLens: s(body.readingLens).slice(0, 80) } : {}),
    ...(body.quickLook === true ? { quickLook: true } : {}),
    ...(body.shape && body.shape !== "hierarchy"
      ? { shape: s(body.shape).slice(0, 12) }
      : {}),
    ...(t?.kind
      ? {
          target: {
            kind: s(t.kind),
            text: s(t.text).slice(0, 400),
            ...(t.date ? { date: s(t.date) } : {}),
          },
        }
      : {}),
  };
};

export const nodeAxes = (
  body: GenerateBody,
): { nodeKind?: NodeKind; domain?: Domain; cell?: Cell; lesson?: string } & Pick<
  GenerateBody,
  "spine" | "digests"
> &
  ReturnType<typeof topicAxes> => {
  const k = asNodeKind(body.nodeKind);
  const d = asDomain(body.domain);
  const cell = cellOf(asImportance(body.importance), asDifficulty(body.nodeDifficulty));
  return {
    ...(k === "concept" ? {} : { nodeKind: k }),
    ...(d === "general" ? {} : { domain: d }),
    // The default cell writes the pre-grid prompt, so it keys to its old row.
    ...(cell === DEFAULT_CELL ? {} : { cell }),
    // The spine and the digests before it (`withSpine`), omitted when absent.
    // Only Perform is stamped with a lesson: the spine is what COULD be taught,
    // the lesson what was, and a run may ask for nothing else.
    ...(body.spine ? { spine: body.spine } : {}),
    ...lessonAxis(body),
    ...(body.digests?.length ? { digests: body.digests } : {}),
    ...topicAxes(body),
  };
};

export const labels = (v: unknown, max: number = CAPS.listItems): string[] =>
  Array.isArray(v)
    ? v
        .filter((x): x is string => typeof x === "string")
        .slice(0, max)
        .map((x) => x.slice(0, CAPS.nodeLabel))
    : [];

/** A judge rubric off the wire, capped. Shared by every mode that diffs an
 *  answer against rows — Feynman, Recall and Perform — because the *wire*
 *  shape is the same even where the grading is not. */
const rubricOf = (
  body: GenerateBody,
): Array<{ subPoint: string; mustConvey: string[] }> =>
  Array.isArray(body.rubric)
    ? body.rubric
        .filter(
          (r) =>
            typeof r === "object" &&
            r !== null &&
            typeof r.subPoint === "string" &&
            Array.isArray(r.mustConvey),
        )
        .slice(0, CAPS.listItems)
        .map((r) => ({
          subPoint: r.subPoint.slice(0, CAPS.nodeLabel * 2),
          mustConvey: r.mustConvey
            .filter((m): m is string => typeof m === "string")
            .slice(0, 4)
            .map((m) => m.slice(0, CAPS.nodeLabel * 4)),
        }))
    : [];

/** The judged rubric, which every judge mode that reads one requires. */
export function rubricRows(body: GenerateBody) {
  const rows = rubricOf(body);
  if (!rows.length) throw badRequest("rubric is required");
  return rows;
}

/** About 1.5 MB of base64; a full canvas of line art is a fraction of it. */
const SKETCH_MAX = 1_500_000;

/** judge-perform's drawing, or nothing: only a PNG data URL under the cap
 *  reaches a prompt. */
export function sketchUrl(v: unknown): string | undefined {
  return typeof v === "string" &&
    v.length <= SKETCH_MAX &&
    /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v)
    ? v
    : undefined;
}

/**
 * Candidate nodes a request offers a generator to choose among — Connect's
 * prior pool, the placement's probe candidates.
 *
 * Here rather than inline at each `case`, because it is request vocabulary and
 * both copies had to agree: a pool parsed one way in one branch and another
 * way in the next is a cache key that depends on which branch read it.
 */
export const poolOf = (body: GenerateBody): Array<{ id: string; label: string }> =>
  Array.isArray(body.pool)
    ? body.pool
        .filter(
          (p): p is { id: string; label: string } =>
            typeof p === "object" &&
            p !== null &&
            typeof p.id === "string" &&
            typeof p.label === "string",
        )
        .slice(0, CAPS.listItems)
        // Every label reaches a prompt — capped like any other node label.
        .map((p) => ({
          id: p.id.slice(0, CAPS.nodeLabel),
          label: p.label.slice(0, CAPS.nodeLabel),
        }))
    : [];
