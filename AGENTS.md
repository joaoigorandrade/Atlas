# AGENTS.md

Atlas is a learning platform built around a living concept map. Since the
2026-11-27 pivot it has **one flow** (`docs/PLAN-FLOW.md` is the design): a map
of 1-4 concepts, each run through the same four phases — Consume → Explain →
Perform → Retain — and a Mock Exam that closes the map. A concept can go
deeper (levels II and III). All content is AI-generated per topic via
OpenRouter (see "AI content generation" below).

## Repository layout

| Folder     | What it is                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| `web/`     | The Next.js app: web client **and** the API (`app/api/`, `lib/server/`) — one Vercel deploy, Root Directory `web` |
| `ios/`     | The native app — its own rules in `ios/AGENTS.md`                                                                 |
| `backend/` | Supabase: `supabase/migrations/` and the ops SQL (`budgets.sql`)                                                  |
| `docs/`    | Spec, plans, research                                                                                             |

**Every path below that names `app/`, `components/`, `lib/`, `tests/`,
`scripts/` or `public/` is relative to `web/`, and every `npm` command runs
from `web/`.**

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript 5 (strict)
- No UI framework, no CSS-in-JS library — inline styles + design tokens
- Fonts via `next/font/google`: IM Fell English (`font.display`, titles), IM Fell English SC (`font.caps`, kickers — `font.mono` is an alias), EB Garamond (`font.serif`, body), Instrument Sans (`font.sans`, dense controls only)

## Commands

```bash
npm run dev            # dev server on :3000
npm run build          # production build — must pass before pushing
npm run start          # serve the production build
npm run typecheck      # tsc --noEmit
npm run lint           # eslint — real-bug rules only, no style
npm run format         # prettier --write .  (format:check to verify)
npm test               # vitest (test:coverage adds the lib/** floor)
npm run size           # file-length ratchet — see below
npm run e2e            # playwright, on fixture mode — see docs/AGENT-TESTING.md
```

Every one of those is a required CI check (`.github/workflows/ci.yml`), one
status check per gate.

**Fixture mode.** `ATLAS_FIXTURES=1 npm run dev` answers every generation from
`lib/server/fixtures.ts` instead of OpenRouter — deterministic, instant, free —
and stands in for Supabase auth and persistence. It is the only way to drive
the app past onboarding without spending money and waiting on a model, so it is
what Playwright and any browser-driving agent run against.
`POST /api/test/seed` (fixture mode only) lands the app directly on a given run
state. Controls carry `data-testid`s in a fixed vocabulary
(`screen-*`, `node-*`, `phase-*`, `action-*`). **`docs/AGENT-TESTING.md` is the
full map — read it before driving the app in a browser.**

**The size ratchet.** `size-budget.json` holds a line ceiling per file: 400 by
default, an explicit entry for the files already over it. CI fails when a file
grows past its ceiling, so size can only go down. When a file shrinks, run
`node scripts/size-budget.mjs --update` in the same PR to lower its entry —
ceilings never rise. Adding a genuinely new large file means editing
`size-budget.json` by hand, on purpose, in review.

## Layout

- `app/` — App Router shell only (layout, fonts, global keyframes). Pages stay thin; screens live in `components/`.
- `components/AtlasApp.tsx` — the shell: it composes the hooks in `components/atlas/` and renders. It holds no logic of its own.
- `components/atlas/` — where the cross-screen state actually lives, one hook per owner: `useRunState` (everything persisted — graph, mastery states, positions, cards, cached generations), `useSessionState` (what is open and what is streaming), `useGeneration` (the one seam every foreground generation goes through), `useSpiral` (the phases as **one** state machine — they transition into each other, so splitting per phase would push every transition through another ref; `phaseLedger` is the one piece split out, because it is bookkeeping rather than a surface and every handler calls it from inside a `useCallback`), `useOnboarding`, `useWarming`, `useDerived` (the view model), `useNavigation`, `useCanvas`, `useToast`, `useViewport`. Anything a hook returns that a dependency array names **must be stable** — an unstable identity here re-hydrates the whole app every render.
- `components/onboarding/`, `components/map/`, `components/session/` — presentational screens; they receive state + callbacks as props and hold no app state.
- `lib/curriculum/` (barrel at `lib/curriculum.ts`'s old import path, `@/lib/curriculum`) — the mastery-state vocabulary, session engines (pure reducers), and the re-planning model (gap spawning, goal ordering, pace math), split per phase plus `types`, `adherence`, `calibration`, `replan`. Types and logic only — no domain data lives here.
- `lib/theme.ts` — design tokens. Never hard-code a color/font that has a token. Every colour is a `[light, dark]` pair (`PAIRS`, the dark half shared with iOS `Palette`) exposed as a `var()`, so the scheme follows `prefers-color-scheme` with no re-render; take an opacity with `alpha(c, pct)` or `rgba(var(--<token>), a)` (bare `--<token>` holds the RGB channels) — never a `${c}33` suffix — and shadows in `--shade`, never ink. What can't resolve a `var()` (a baked bitmap, the atlas worker) reads `raw(scheme)` via `useScheme`. The app is drawn as an old atlas: rag paper, iron-gall ink, engraved type. Any inline text size under 12px goes through `small(px)` (it floors at 12px on phones via `--at-type-floor`), a state or phase colour used as _text_ through `asText(c)`, and `inkGhost` is for ornament, not for words. Every `button`/`[role=button]` gets an invisible 44px hit area on touch screens (`globals.css`), so a control may be drawn small but never needs a bigger box just to be tappable.
- **Surface vocabulary** (`lib/theme.ts`): `elevation` (`rest` a card, `raised` the one thing to act on, `float` over the page, `well` pressed in), `radius`, the `type` scale and `measure` (the reading column). Pick by role, never write a shadow, corner or title size by hand. Exactly one `raised` plate and one primary button per view; the engraved double rule (`cartoucheStyle`) is for the one ornamental frame a page may have. A chosen option is ink on card (`Segmented`), never a phase colour — a phase's colour lives in its kicker and marks. IM Fell has only old-style figures ("10" reads as "IO"), so a number a learner must read is set in `figures`, not `font.caps`.
- Per-surface CSS lives in `app/ui.css`, `map.css`, `session.css`, `home.css`; `globals.css` is the paper, the motion vocabulary and what every surface shares.
- `components/ui/` — the shared chrome: `Masthead` (the 58px page head every sheet, the dashboard and the profile wear), `Button` (`primary` / `secondary` / `quiet`), `Plate` / `plateStyle` (a card), `Segmented` (a choice of two to five), `Meter` (progress), `fieldStyle` + `.at-field` (where a learner writes), `SwitchMark`, and `Ornaments` (`CompassRose`, `Fleuron`, `WaxSeal`). Reach for these before styling a header, CTA or card inline.
- `components/session/parts/` — what every phase shares: `Composer` (the field, the mic and submit in one well), `Choice` (a multiple-choice row; colour only once judged, always with a mark), `PhaseTrack` (where in the four phases this is) and `PhaseShell`. Their hover and media rules live in `app/session.css`.
- Paper and textures are static on purpose (the user runs Safari, which re-runs filters and blend modes per frame): `.at-paper`, `.at-endpaper`, `.at-deckle`, `.at-dropcap`, `.at-flowerbreak` in `app/globals.css`, over images generated by `node scripts/textures.mjs` into `public/`. Never add a live `filter`, `backdrop-filter`, `mask` or `mix-blend-mode` to a large or moving surface.
- Changing screen is a crossfade: `usePageTurn` (`components/atlas/usePageTurn.ts`) wraps the one screen setter in `document.startViewTransition`, and `globals.css` animates the snapshots. So sheets have no enter/exit of their own — don't reintroduce a presence lag on a screen, or the leaving page ends up in the new snapshot.
- `lib/i18n.tsx` — the language seam. There is no catalog file on the web: each
  component keeps its own `STRINGS = { en, "pt-BR" }` beside its markup and
  reads it through `useT`; the context only tracks which language is active and
  where that answer came from (`languageAction` is what keeps a device's guess
  from overriding the language a run's content is written in). See **Both
  languages, always** below.
- `lib/speech.ts` — the voice seam: dictation, read-aloud, the device-level `atlas.voice` preference. No component touches a speech API directly. The two halves run on two engines. **Dictation** is browser-native `SpeechRecognition` — no key, no cost, and the only thing that gives the live as-you-talk transcript. **Read-aloud** is a hosted engine behind `/api/speech` (`lib/server/tts.ts`, Speechify), because the browser's own voices are a per-OS lottery and report no word timing; the hosted one returns per-word timestamps, which is what the read-along highlight and the progress ring are built on. There is deliberately **no `speechSynthesis` fallback** — without `SPEECHIFY_API_KEY` the control simply isn't offered (`NEXT_PUBLIC_TTS_ENABLED`), so voice quality never depends on the browser.
- `lib/rich.ts` — the markdown walk `components/Rich.tsx` renders, as a pure function. Read-aloud speaks `spokenText()` and gets character offsets back, so the string the engine says and the string the reader sees must be the same one; `Rich` takes a `speak` range and marks the word being spoken.
- `lib/server/` — the OpenRouter client (`openrouter.ts`) and the per-kind content generators, one file per kind in `generate/` (prompts, validators, layout/ids/offsets post-processing) over a shared `common.ts`, behind a barrel at `@/lib/server/generate`. Server-only; the API key never reaches the browser.
- `app/api/generate/route.ts` — the single generation endpoint the client posts to; `lib/api.ts` is its typed client wrapper.
- `app/api/health/route.ts` — public liveness probe: `{ ok, supabase, ms }`, 503 when Supabase is unreachable. Point uptime checks here. It deliberately does not probe OpenRouter — that would cost a model call per check.
- `app/api/speech/route.ts` — read-aloud synthesis: auth-gated, one plain segment in, base64 audio + per-word marks out. Clips are cached in `speech_cache` (`lib/server/speechCache.ts`) and shared across users, so a section is billed once however many learners read it — deliberately its own table, since `content_cache`'s version moves whenever a _prompt_ does and audio for unchanged prose must not be re-billed for that.

## Both languages, always

**Every line of copy ships in pt-BR and en-US.** Not "eventually" — a surface
with a Portuguese string and no English one is unfinished, on either client.

- On the web that means a `STRINGS = { en: {...}, "pt-BR": {...} }` object next
  to the component, read through `useT`. A table that lives outside its
  component (`lib/toastCopy.ts`, `components/atlas/dashboardCopy.ts`, …) is
  covered by `tests/i18nCoverage.test.ts`, which fails on a missing key, an
  untranslated line that came out identical in both languages, and a builder
  that drops its argument. Add new tables to that test.
- Never concatenate a sentence out of a stem and a clause: the two languages
  don't put the pieces in the same order. Write both sentences whole, and let
  an interpolation carry only a value.
- Phase names (Consume, Explain, Perform, Retained) are product vocabulary and
  stay English in both languages. Everything a learner
  reads around them is translated. They live in `PHASE_DEFS`
  (`lib/curriculum/phases.ts`); a new phase adds its label there and to
  `PHASE_SKIP_NUDGE`, which is `Record<PhaseId, string>` so TypeScript catches
  a missing one.
- On iOS the mechanism is different — a String Catalogue, not a lookup table —
  and `ios/AGENTS.md` §Copy is the rule there. The requirement is the same one.

## The one ladder

Every node runs `LADDER` (`lib/curriculum/phases.ts`): Consume → Explain →
Perform → Retain, stamped on the node at build and stored in
`nodes.phase_plan`. There is no goal, no placement, no overnight hold and no
gap spawning; `topics.goal` is always `"glance"` (the server writes it whatever
a client sends) because it is what the `quickLook` cache-key axis is stamped
from.

- **State is derived from the ledger.** A node stores which phases it finished
  (`phasesDone`) and `stateFromPlan` (`lib/curriculum/calibration.ts`) says what
  that makes it. Nothing writes a mastery literal; handlers call
  `completePhase(node, phase)` on `phaseLedger`. A concept is learned when its
  Perform passes; Retain is closed by review history (`reviewed`), never by a
  session, so `planGates()` excludes it.
- **Hand-offs read the plan.** Only `enterOwedPhase` decides what opens next. A
  passed Perform hands on to the "Guardar" pass over the concept's cards
  (`onLearned` → `enterReview`); the map then walks on to the next concept.
- **Every phase is purpose-built**: its own reducer in `lib/curriculum/`, its
  own generator and validator in `lib/server/generate/`, its own grader and
  screen. What they share is plumbing — `generate()`, the warm queue,
  `phaseLedger`, `PhaseShell` — and the per-concept **spine**
  (`lib/curriculum/spine.ts`): ranked key ideas, most-used cases, edge cases and
  misconceptions with ids, which every phase reads. The spine is data, not a
  shared engine.
- **No gate is passed by clicking.** A Consume check is open-answer first and
  answered once; Perform is judged step by step against `mustShow`; a review
  card answered in own words is graded by the `recall` judge, which only
  _suggests_ the grade. A missed card never changes the map.
- **Kind** (`fact | concept | procedure | principle`) changes how a phase is
  written (`kindNote`), never which phases run. **Difficulty** sizes the work
  (`CELL_BUDGET`, `consumeBand`); every node is `working`.
- **Levels** (`lib/curriculum/depth.ts`): a mastered concept with `deeper` specs
  can spawn level II, then III — a hidden node on the same city that runs the
  same `LADDER`; `isCore` keeps it out of every total.

The rail is driven by `data-phase` (the phase id), never by
`action-phase-${i}`.

## AI content generation

All learning content is generated per topic through OpenRouter — the concept
map at onboarding (`kind: "curriculum"`, streamed one concept at a time in
prerequisite order), and each phase's material on first entry (`consume`,
`explain`, `perform`, `retain`), cached per node for the run in `AtlasApp`.
One kind feeds the others: `spine` (`generate/spine.ts`, `lib/server/spineJob.ts`),
the per-concept-level ranked inventory of `docs/PLAN-FLOW.md` §2 — key ideas,
commonest cases, edges, misconceptions, terms — with ids stamped server-side
(`K1…`, `C1…`, `E1…`, `M1…`). The writer over-generates and Jev orders each bucket
(`generate/spineRank.ts`); ids are stamped after the ranking. Only the server makes
it, and only through `makeSpine` (`lib/server/makeSpine.ts`): one row per node in
`node_content`, first writer wins. The request is derived from the topic's own rows
(`spineRequest`), never from what a client says. It is made when a map lands
(`warmSpines`), when a phase needs one that is missing (`withSpine`), and, as a
backstop, when a reading is recorded without one (`ensureSpine`). `withSpine` is
part of the same-key rule: every path that hashes a Consume, Explain, Perform or
Retain job goes through it, and it drops any `spine`/`digests` a client sent.
`/api/generate` makes what is missing; `/api/content` never does — a missing spine
there is a miss. A spine that fails is logged and the phase is written without it.
Where the learner stands on each item is derived (`lib/curriculum/spineStanding.ts`)
from the signals each phase notes in `phase_progress` and from the cards; the same
signals go to `phase_attempts.detail.signals`, which `weakSpines` reads to put the
missed items first on the exam. The field card shows it (`SpineLedger`).
Every phase's prompt reads the spine when the request carries one, and falls back to
the lesson when it does not: `spineNote.ts` renders only the buckets a phase uses, at the END of the
prompt with everything else about this concept (the rules before it are a prefix
every concept shares), and every id the model writes back (`covers`, a step's or
a card's `spine`) is cut to real ones by `knownIds`. A rule that would only make
a pass better (an idea left uncovered, an untagged step) goes through
`generateSalvaging`: it earns the corrective retry but never loses a usable pass.
One kind is smaller than a phase: `summary` writes the single sentence the node
rail says about a concept, and exists only as a backfill — a generated map
writes every node's `summary` inline, but a run built before summaries (or a
concept whose sentence the map generation dropped) has none, and the rail's
fallback is copy about the mastery state, which is identical under every
concept in that state. It lands on the node in the graph, so it is saved with
the run snapshot and written once per concept, ever.
Two kinds are finer-grained than a node, both of them Consume's. `model` is a
single lens (Simpler / Example / Analogy / Go deeper) opened over a single
section, keyed on that section's own prose and cached per (node, section,
lens). `passage` is "ask about this": the learner's question about a stretch of
prose they highlighted, streamed a paragraph at a time and — like `judge` —
never cached, since the inputs are one learner's selection and one learner's
words.
One kind spans the whole map: `exam`, the **mock exam** a learner can sit
once every concept is mastered (`mapFinished`; the invite is
`components/map/ExamInvite.tsx`, the sheet `components/session/ExamView.tsx`,
the session `useExam` over the pure `lib/curriculum/exam.ts`). They choose the
size (`EXAM_SIZES`) and the difficulty; the server spreads the questions over
the pool (`examAllocation`), stamps ids and shuffles every question's options
(`lib/server/generate/exam.ts`). It is uncached — a retake is a new paper, and
the allocation starts from a random phase so a retake also asks about other
concepts — and it is not a phase: it reads the map and writes no mastery,
pointing a missed concept back to its node instead. Each missed question is
**written back** as a review card due now (`components/atlas/examWriteBack.ts`,
source `Exam`, never counted as the node's own Retain card). Where the map's
concepts have **spines**, the server stamps them onto the request
(`withSpines`, from the topic's `node_content` — a client's are dropped) and
every question targets one K/C/E/M item and carries its id in `spine`. The allocation is enforced,
not only requested: the server's `Paper` refuses a question over its concept's
share, off the plan, or repeating one already asked. The paper **streams** one
question per frame (the learner starts on question 1 while the rest are
written); whatever the stream drops is topped up by one retried single-shot call
for exactly the missing questions. Answers are addressed by question id
(`pick`), because an own-words answer is judged after the learner may have moved
on. The paper being sat and the finished papers' scores (`examHistory.ts`, the
exam _book_) live in this device's `localStorage` per topic (`lib/examStore.ts`)
— a reload resumes the paper, and the setup page shows the score trend. They are
a rehearsal on one screen, not mastery or content, so they are not part of the
synced run.
Every per-node generation also carries the **map around the concept**
(`conceptBoundary` in `lib/curriculum.ts` → `boundaryNote` in `generate.ts`):
the labels of every ancestor (already taught — build on it, never re-teach it)
and of every other concept on the map (taught by its own pass — never explain
it here). Without it each pass is written as if its concept were the only thing
the learner will ever read, and the map's content overlaps and spoils itself.
It is part of the cache key for `consume`, `socratic`, `feynman` and
`crucible`, so a warm and the click after it must derive it from the same
`boundaryOf` callback; gap nodes are excluded so the row stays shared across
learners on the same topic.
A map can also sit in a **continent** (`continents`, `topics.continent_id`):
maps that belong together, drawn as one landmass (`ContinentScreen`) and
grouped on the dashboard. What the sibling maps teach reaches every per-node
prompt and the map build as `neighbours`, and **only the server sets it**:
`withNeighbours` (`lib/server/store/continents.ts`) stamps the body from its
`topicId` before `resolveJob` in `/api/generate`, `/api/content` and the
frontier warm. So no client carries the axis, and a map outside a continent
omits it and keys to the row it always did.

Configure via
`.env.local` (see `.env.example`): `OPENROUTER_API_KEY` (required),
`OPENROUTER_MODEL` (default `deepseek/deepseek-chat`),
`OPENROUTER_BASE_URL` (override for tests). Generated JSON is
validated server-side with one corrective retry; ids, graph layout, and gap
placement offsets are always computed server-side, never trusted from the
model.

**Decisions go to Jev.** `lib/server/decide.ts` is a second OpenRouter path,
`/systemone` (TypeSafe's Jev): a state plus typed questions in, calibrated
probabilities out, in ~0.5s for a fraction of a cent. Wherever a call's job
is to _pick from a fixed set_, Jev is asked first and its answer counts only
at or above `SURE`; below that, or on any failure, the call site runs the LLM
path it always had. The questions live in `generate/jevJudge.ts` (every judge
mode but Perform: the ruling is told to the LLM and pinned over
every frame through `judgeStream`'s `decided`, so the critique can never argue
with the verdict) and `generate/jev.ts` (verify's blind solve, the Consume
boundary check that keeps an overlapping pass out of `content_cache`, the map's
kind/cell backstop, a new map's continent). Jev writes no prose: every word a
learner reads is still the LLM's. `DECIDE_MODEL=off` turns it all off.

**What is written is read back.** `generate/proof.ts` runs over every Consume
section, Perform key and card deck: a second model returns exact corrections,
applied in place, and it fails open. On a topic a country's law or standard
governs (`locale` set) the reader searches the web, and the spine is checked
line by line first, failing **closed**: a line no source confirms is dropped,
and with no check there is no spine, so no phase states a regulated figure
(`topicNote`). `generate/cardCheck.ts` asks Jev about each card on its own.

## Never make a screen wait on a model

Generation is seconds; a screen entry should be milliseconds. Three layers keep
it that way, and a new surface must use all three:

**`docs/CONTENT-STORAGE.md` is the contract for all of this** — one shape on
the wire, one address, one mirror policy per platform. Read it before changing
how content is stored, addressed or read on either client.

- **`content_cache`** (`lib/server/contentCache.ts`) — every cacheable
  generation is addressed by a SHA-256 of its exact prompt inputs and stored
  shared across users, so the second learner to open a concept pays neither the
  latency nor the spend. `/api/generate` reads it before spending a call and
  writes through after; only `judge` is uncacheable (it grades one learner's own
  words). Service-role only — RLS is on with no policies. **A hit is returned to
  the client without re-validation**, so changing a payload's shape means
  bumping `VERSION` in that file — otherwise stored rows in the old shape flow
  straight into the new renderer. A bump abandons every row in the table, and
  the TTL prune drops cold ones: neither may cost a learner their content, which
  is why `node_content` keeps the payload beside the pointer and the prune skips
  addressed rows. A prompt change that leaves the shape alone moves one kind,
  not the table: bump that kind's entry in `PROMPT_REV` (same file), and every
  other kind keeps its address. `docs/CONTENT-STORAGE.md` is the contract.
- **`lib/server/job.ts`** — normalization, cache key, and generation resolved in
  one place, so `/api/generate` and the `/api/content` batch read address the
  same row. A new kind goes here, not in a route.
- **`lib/warm.ts`** — the client's deduped, concurrency-capped background queue.
  `AtlasApp` batch-reads the cache for the nodes ahead on map open, warms the
  misses, and hands off phase-to-phase (Consume warms Explain, Explain warms
  Perform). A click on something already warming joins
  that request rather than starting a second one.

The rule that makes it safe: a warm and the click that follows must derive
their inputs from the _same_ function (the `*Params` callbacks in `AtlasApp`).
Compute a pool or a label list twice and the keys diverge — you get a cache
miss and pay for the generation twice.

A fourth layer covers the wait no cache can hide — the _first_ generation of a
kind, where latency is dominated by sequential output decoding:

- **`lib/server/stream.ts`** — progressive delivery. A generator yields
  `StreamFrame`s (one named slot of the eventual payload) and the route writes
  them out as NDJSON, so a screen paints on its first item instead of its last.
  `Job.shape` declares what a complete set looks like; `framesToPayload`
  assembles it back into exactly what `Job.run()` would have returned and
  returns **null** on a short or gappy set. Nothing incomplete is ever written
  to `content_cache` (hits skip validation) or to a `*Cache` in `AtlasApp` —
  partial content lives in a `live*` state so `isCached` and the warm dedupe
  can't mistake it for a finished pass.
- **Token-by-token** is the layer under that, for the kinds whose unit is prose
  a learner reads _while_ it appears. `streamJsonObjectsProgressive`
  (`openrouter.ts`) repairs the half-decoded object in the buffer with
  `closePartialJson`, runs it through a _lenient_ validator supplied per kind,
  and yields it as a redraw; the generator re-sends it as a frame at the slot
  it is writing with `partial: true`. Those frames are rendered and nothing
  else: `ndjsonStream` doesn't retain them, `framesToPayload` drops them, and
  `collectFrames` (client) drops them, so a redraw can never be assembled,
  cached, or mistaken for the answer. A complete frame for the same slot always
  follows and replaces it. Redraws are throttled (`OPENROUTER_PARTIAL_MS`,
  ~66ms) because each one carries the whole object — per-token frames would
  cost O(n²) bytes on a long answer.
  It is on where prose is the unit and the learner is watching it land: the
  passage aside, the model view's beats, and the judge's critique (drafting
  `response` only — a half-written _verdict_ is a different classification than
  the one the model settles on, and the verdict drives mastery writes). It is
  deliberately off for `consume`/`socratic`/`feynman`/`curriculum`, whose items
  are structured objects — a section without its `check`, a step without its
  `replies`, has nothing coherent to render, and every renderer would have to
  become partial-tolerant to show half of one. `StreamingText`
  (`components/Pending.tsx`) is the shared "being written" mark: the text so
  far plus a blinking nib, ink dots while it's still empty.
- The first frame is pulled _before_ committing to a 200, so a real failure
  still surfaces as an error status. Each streaming generator falls back to its
  single-shot, retried `run()` if it fails before yielding anything; after that
  it surfaces, and the client keeps whatever landed.
- Streaming has **no corrective retry and no model-fallback chain**, and
  `streamJsonObjects` uses the _content_ model role. Don't stream a call that
  needs either — notably the judge.
- A payload's _shape_ is chosen so a partial one still means something.
  `framesToPayload` only assembles flat parts, so the map travels as a flat
  `nodes` list where each node carries its own `prereqs` rather than as
  `{graph: {nodes, edges}}` — `graphFromMapNodes` (`lib/curriculum.ts`) derives
  the graph on both sides, and derives a _real_ one from the first three
  concepts, which is what lets the canvas paint mid-stream. Anything the whole
  payload is needed to compute is re-sent at the end instead: the map's columns
  can't be centred until their height is known, so the settling pass re-yields
  every node at its original index and frame replacement folds it in.
- A surface that renders a streamed list must not derive "am I on the last
  one?" from the array's length: carry an explicit total, or the session ends
  as soon as the learner answers the first item that has landed.
- A surface that dispatches against streamed content must read it the same way
  it renders it — the committed cache _or_ the live stream (Consume reads
  `consumeCache` or `liveConsume`). Reading only the cache makes every action a silent no-op
  until the stream finishes, which looks like a dead button, not a wait.
- **`after()`** (`app/api/generate/route.ts`) can warm the new map's frontier
  server-side once the build response has flushed. It is off for the one flow
  (the client warms every concept), except for the spines, which are always the
  server's (`warmSpines`). It records through the same `logGenerationCalls` helper as
  everything else.

`generation_log` rows are _model calls_ (what tracks spend), and `job_id`
groups them into _jobs_ (the surfaces a learner asked for). A job that fans out
declares `Job.cost`, which is how many rows it writes.

**One learner, 500 jobs a day.** `lib/server/quota.ts` counts the day's distinct
jobs with `generation_jobs_today()` (`GENERATION_DAILY_LIMIT` overrides the
number) and refuses paid work past it with a 429, reason `daily_limit`: in
`/api/generate`, `/api/speech` and `/api/example-image`, the last two of which
log a row of their own. It is checked after the cache, so content that already
exists always opens, and a counter that cannot be read refuses nobody. There is
still no monthly ceiling: `generation_calls_this_month()` is how you read the
spend. The other brakes are the shared `content_cache`, the input caps in
`lib/server/job.ts` and the models in `lib/server/modelChain.ts`, whose chain
always ends on `DEFAULT_MODEL` so a retired fallback slug cannot empty it.

## Logs

`lib/log.ts` is the only way anything writes a log line, on the server and in
the browser: one JSON object per line, `{ lvl, evt, ...fields }`, with error
bodies truncated at 600 chars and a `req` request id that also travels back to
the client on the `x-atlas-request-id` header. That is what makes "it failed" a
grep, not an investigation.

Server lines land in Vercel's runtime logs and in any drain attached to them —
`lvl:"error"` is an error-budget query, `evt:"generate_request"` and the
`generation_log` table are the spend picture, `req` joins a learner's report to
the exact request. No
telemetry vendor and no logging table: the platform already stores and queries
these, and a second store would be a second thing to keep alive. Never
`console.log` directly, and never log a raw upstream body — `describe()` bounds
it.

## Auth & persistence (Supabase)

- Accounts are Supabase email magic links via `@supabase/ssr`: `middleware.ts`
  refreshes the session and redirects signed-out visitors to `/login`;
  `app/auth/confirm/route.ts` lands the emailed link. Always gate server-side
  with `supabase.auth.getClaims()` — never `getSession()`.
- Clients live in `lib/supabase/` (`client.ts` browser, `server.ts` server,
  `middleware.ts` session refresh). Env vars keep their unprefixed names in
  `.env.local`; `next.config.ts` mirrors URL + publishable key to
  `NEXT_PUBLIC_*` for the browser.
- **Learner data moves only over `/api/v1`.** Neither client touches PostgREST:
  the server owns the schema, so it can change without releasing two clients.
  Supabase is auth plus a database. `lib/persistence.ts` is the wire contract
  (a topic, a profile, a node delta) and the browser's client for it;
  `lib/server/store.ts` is the data layer behind the routes. RLS stays on as
  defence-in-depth and every route uses the caller's bearer.
- **A run is rows** (`backend/supabase/migrations/20260907120000_normalize.sql`):
  `topics` → `nodes`, `edges`, `cards`, `node_content`, all `on delete cascade`,
  plus `profiles` for what belongs to the learner rather than to a topic (the
  streak, the daily target, the reminders). Deleting a topic is one statement
  and cannot leave anything behind — that guarantee is the schema's, not any
  call site's, which is why there is no cleanup list to keep in step.
- **Writes are deltas.** A node drag is one row's x/y; a graded card is one row.
  Nothing uploads a whole run, and _nothing uploads content at all_ — the
  generate route records a payload against the topic the moment it exists, from
  either client. `GET /api/v1/bootstrap` is the whole first paint in one request.
- **One scheduler.** `lib/fsrs.ts` on `ts-fsrs`: the browser calls it locally,
  the phone reaches it through `/api/v1/topics/:id/review`, which answers with
  the deck _and_ the real interval for every grade button. Two implementations
  is how the phone's cards used to disagree with the browser's.
- What stays JSON: a node's per-phase progress record, which exactly one screen
  reads and writes whole. Normalizing it would buy nothing and cost a join.

## Conventions

- Styling is inline `style={{...}}` objects matching the design file (`Learning
Platform.dc.html` in the Claude Design project). Two things a pseudo-class
  can't reach from an inline style live in `app/globals.css` instead: the shared
  keyframes (`pulseGlow`, `assemble`, `fadeUp`, `softIn`, …) and the **interaction
  layer** — the `at-press` / `at-lift` / `at-tint` classes that carry
  every hover, press and focus state. Anything tappable gets `at-press`; a card
  or a map node gets `at-lift`. An inline style beats those classes for the same
  property, so an element wearing one must not also set `transform` or
  `transition` inline — move it to a wrapper.
- Motion values come from `motion` / `transition()` in `lib/theme.ts`, the same
  way colours come from `color`. Never hand-write a duration or an easing curve.
- A hover that _says something_ is `HoverHint` (`components/HoverHint.tsx`),
  never a `title` attribute: it dwells before opening, opens on keyboard focus
  too, and is portalled to `<body>` so a scrolling rail can't clip it. The map's
  own version is `NodeHoverCard` — the state, phase and cost of a hovered
  concept, read off the same `StateMap` the detail rail reads. Both use the
  `peekIn` / `peekOut` keyframe pair via `usePresence`.
- Node mastery states are the app's shared vocabulary: `unknown | frontier | learning | shaky | mastered | gap`. Use `STATE_COLOR` / `STATE_LABEL` from `lib/curriculum.ts` — never invent a state or a color for one.
- Mastery state is live: `AtlasApp` holds one `StateMap` of stored progress (`ProgressState`, everything but `frontier`); `frontier` and locking are always derived from prerequisites via `displayStates` — never store `frontier` or a locked flag. New surfaces read and write that `StateMap`, nothing else.
- Every question is asked open-ended first. A surface that also has a closed
  (pick-an-option) form renders `AnswerModeToggle` + `OpenAnswer` from
  `components/OpenAnswer.tsx`, defaulting to "Own words": the free-text answer
  goes to the `judge` mode `"choice"`, which returns the option index the closed
  path already keys on. Never ship a question that can only be answered by tapping.
- A free-text box gets `<MicButton>` from `components/VoiceInput.tsx` beside it —
  speaking is an alternative to typing on every answer surface. It renders
  nothing where the browser can't dictate or the learner has voice off, so the
  fallback is free; voice follows the language setting, never a second choice.
- Client components declare `"use client"`; keep server components the default elsewhere.
- Mutable interaction state that shouldn't trigger renders (drag, pan, timers) lives in refs; renderable state in `useState`.
- Path alias: `@/*` from the repo root (e.g. `@/lib/theme`).

## Verifying changes

`npm run build` must pass. For UI changes, drive the real flow: `npm run start -- -p 3100`, then use Playwright with the preinstalled Chromium (`executablePath: '/opt/pw-browsers/chromium'`) to click through welcome → build → map and screenshot.
