# Driving Atlas as an agent

Read this before touching the app in a browser. It is the map of what is on
screen, how to address it, and how to land on a given state without replaying
onboarding. Everything here is Phase 1 of `docs/PLAN-QUALITY.md`.

## The one thing that makes this possible: fixture mode

```bash
ATLAS_FIXTURES=1 npm run dev
```

Every generation — the map, the reading pass, every judge call — is answered
from `lib/server/fixtures.ts` instead of OpenRouter. Deterministic, instant,
free. Without it, every screen past onboarding waits on a live model call.

The same flag is what `playwright.config.ts` boots the app with, so the server
Playwright drives and the server a browser-driving agent (Playwright MCP)
should drive are the same server.

### What fixture mode fakes

| Faked                                  | How                                                             |
| -------------------------------------- | --------------------------------------------------------------- |
| Every model call                       | `fixturePayload()` in `lib/server/fixtures.ts`, per kind        |
| Supabase auth / quota / generation log | `fixtureSupabase()` — a signed-in stand-in learner, empty quota |
| The login redirect                     | `lib/supabase/middleware.ts` short-circuits                     |
| `run_states` persistence               | An in-memory map behind `/api/test/seed` (`lib/persistence.ts`) |

### What it does **not** fake

- **The request contract.** `resolveJob` still normalizes, still caps every
  input, still throws `BadRequest` — the fixture is swapped in after all of it.
- **The wire format.** A fixture job streams the same NDJSON frames a real one
  does, through `payloadToFrames`.
- **The reducers, the renderers, the persistence shape.** Those are the app.
- **Content quality.** Fixture prose is placeholder prose. A spec asserting on
  the _wording_ of generated content is asserting on the fixture, not the app.

Fixture payloads are typed as the interfaces the renderers consume, so `npm run
typecheck` is what keeps them in step with the app. They are written against the
request that asked for them — node ids and labels come from the job — because
the reducers reject content naming a concept the run has never heard of.

## Landing on a state: the seed route

`POST /api/test/seed` (fixture mode only; 404 otherwise):

```jsonc
{ "subject": "Linear algebra", "snapshot": {/* a RunSnapshot */}, "caches": {} }
```

- `GET /api/test/seed` → every run, newest first. `?subject=` for one.
- `DELETE /api/test/seed` → wipe the store. `?subject=` for one.

**Do not hand-write a snapshot.** Drive onboarding once, read the snapshot the
app itself persisted, then re-seed it with the states you want — that is exactly
what `tests/e2e/helpers.ts` does, and it can never drift from `RunSnapshot`:

```ts
const snapshot = await openRun(page, { foundations: "mastered" });
await openPhase(page, "core-rule", 4); // 4 = Crucible
```

## The testid vocabulary

Applied to navigation landmarks and interactive controls only — not to every
div. Prefer these over text: the app is bilingual and the copy moves.

A change of screen is a crossfade (View Transitions, ~340ms). `data-screen` and
`data-sheet` update one frame after the old page is snapshotted, and the fade is
purely visual — the new page is live under it — so assert on the attributes,
not on a screenshot taken mid-fade. Under `reducedMotion: "reduce"` there is no
fade at all. Input is the exception: while the fade runs (`html[data-turn]` is
set) the browser hit-tests every pointer and touch event to `<html>`. A locator
`click()` waits that out by itself; a raw `page.mouse` or `page.touchscreen`
event must wait for `html[data-turn]` to clear first (`openRun` does).

| Selector                                                                         | What it addresses                                                                   |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `[data-testid=app]`                                                              | The app root. **Read the state off it, don't guess:**                               |
| → `data-screen`                                                                  | `welcome` · `building` · `diagnostic` · `map` · `dashboard` · `profile`             |
| → `data-sheet`                                                                   | the open full-screen surface, or `none`                                             |
| → `data-hydrated`                                                                | `1` once the persisted run has been applied                                         |
| `screen-welcome` · `screen-building` · `screen-diagnostic`                       | onboarding surfaces                                                                 |
| `screen-dashboard` · `screen-profile` · `screen-settings` · `screen-calibration` | the rest                                                                            |
| `screen-continent`                                                               | a continent's atlas — its maps drawn as countries (`data-screen=continent`)         |
| `map-canvas`                                                                     | the map itself (`role="application"`)                                               |
| `node-<id>`                                                                      | one concept chip. `data-state` carries its display state                            |
| `panel-node`                                                                     | the node detail rail. `data-node` carries the selected id                           |
| `action-spine-toggle` · `panel-spine`                                            | the field card's spine ledger, closed by default                                    |
| `spine-<id>` (`spine-K1`)                                                        | one spine item. `data-standing` is `held` · `missed` · `untested`                   |
| `phase-<name>`                                                                   | an open phase surface: `consume` `socratic` `feynman` `connect` `crucible` `retain` |
| `phase-consume-recap`                                                            | the closing recap — a separate full-screen surface that replaces the reading        |
| `action-<verb>`                                                                  | a control (see below)                                                               |
| `field-<name>`                                                                   | an input: `topic` `interests` `answer`                                              |

`action-<verb>` in full:

| Where                                             | Controls                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| onboarding                                        | `build` · `goal-<key>` · `take-placement` · `answer-<i>` · `next` · `start`                                                                                                                                                                                                                                                                                                     |
| too-broad offer (topic `Everything` in fixtures)  | `chart-continent`                                                                                                                                                                                                                                                                                                                                                               |
| dashboard                                         | `new-continent` · `found-continent` · `open-continent` (`data-continent`)                                                                                                                                                                                                                                                                                                       |
| continent                                         | `open-map` (`data-subject`) · `chart-scope` (`data-scope`) · `leave-continent` · `add-to-continent` · `rename-continent` · `dissolve-continent` · `dissolve-confirm` · `back-dashboard` — and, not actions, `continent-review` (desktop) / `continent-due` (phone): the deck that opens one Review pass over every map                                                          |
| map                                               | `primary` · `phase-<i>` · `skip-confirm` · `skip-cancel` · `next-open` (a phone's map with nothing selected; not an action: `phase-stepper` on Explain/Perform, `dashboard-progress`)                                                                                                                                                                                           |
| Consume                                           | `check-<i>` · `continue` · `finish` · `begin-socratic`                                                                                                                                                                                                                                                                                                                          |
| Explain                                           | `reveal` · `mode-<open\|choices>` · `reply-<i>` · `finish` (hands on to the owed rung)                                                                                                                                                                                                                                                                                          |
| Socratic                                          | `submit`                                                                                                                                                                                                                                                                                                                                                                        |
| Feynman                                           | `begin` · `next` · `submit` · `advance`                                                                                                                                                                                                                                                                                                                                         |
| Crucible                                          | `confidence-<i>` · `submit` · `finish`                                                                                                                                                                                                                                                                                                                                          |
| the deck (Discriminate · Predict · Trace · Drill) | `sure-<i>` (Discriminate, Drill: once, before the first case) · `mode-<open\|choices>` · `pick-<i>` · `next` · `finish` · `exit`                                                                                                                                                                                                                                                |
| Recall                                            | `sure-<i>` · `submit` · `scaffold` · `finish` · `exit`                                                                                                                                                                                                                                                                                                                          |
| Retain                                            | `sure-<i>` (turns the card) · `grade-<again\|hard\|good\|easy>` · `continue`                                                                                                                                                                                                                                                                                                    |
| Mock exam (`screen-exam`, finished map only)      | `exam-open` (on the map) · `exam-size-<n>` · `exam-difficulty-<level>` · `exam-start` · `mode-<open\|choices>` · `pick-<i>` · `exam-next` · `exam-back` · `exam-retake` · `exam-setup` · `exam-change` · `exam-node-<id>` · `exit` — and, not actions, `exam-history` (past papers, setup page), `exam-trend` (vs the last paper), `exam-short` (a paper that stopped part-way) |

Two things that catch people out:

- **A section check only mounts once the end of its section is on screen** (an
  IntersectionObserver, `components/session/consume/SectionCheck.tsx`).
  Playwright cannot auto-scroll to an element that does not exist yet — scroll
  the reading first. `scrollToCheck` in `tests/e2e/progression.spec.ts` does it.
- **An answered check stays on screen, disabled, and is answered once.** It
  opens on "Own words" — switch `mode-choices` to click `action-check-<i>`.
  Target `[data-testid="action-check-1"]:not([disabled])`, not `.last()`.
- **Recall holds for a night** after anything is completed on its node
  (`phase_progress.recall.opensAt`). A spec that completes a phase and then
  opens Recall on the same node sees the hold toast, not the sheet — seed the
  rows instead.
- **The six newest phases each have their own surface and their own testids.**
  They are not one screen wearing six names: Predict gates its answer controls
  behind `action-sure-<i>`, Drill opens on the closed form and shows a live
  `rep-clock`, Trace keeps `chain-link-<i>` above the open stage, and Recall
  and Perform report rows (`recall-row-<verdict>`, `perform-step-<verdict>`)
  rather than a score. `phase-progress` and `phase-score` are the two handles
  they do share.

The screen graph, in the order a run walks it:

```
welcome ──build──▶ building ──▶ diagnostic ──start──▶ map
                                                       │
                        node → panel-node → action-phase-<i>
                                                       ▼
              consume → socratic → feynman → connect → crucible → retain
```

Selecting a node: press **Enter** on `node-<id>`. Clicking works for a human,
but a chip lives inside a panned, zoomed canvas and can sit under the plan rail
— the keyboard path is both accessible and position-independent.

## Running the suite

```bash
npm run e2e          # headless, boots its own dev server in fixture mode
npm run e2e:ui       # the Playwright UI
npx playwright test tests/e2e/crucible.spec.ts
```

One worker, on purpose: the seed store is one in-memory map in one dev server.
The first spec to run drives onboarding for real and parks the snapshot in
`test-results/run-snapshot.json`; the rest re-seed from it, which is why the
whole suite takes ~40s rather than ~2 minutes.

## Adding a spec

1. `openRun(page, states?)` — a map with a run on it.
2. `openPhase(page, nodeId, phaseIndex)` — 0 Consume · 1 Socratic · 2 Feynman ·
   3 Connect · 4 Crucible · 5 Retained. It clears the skip nudge for you.
3. Assert on structure and behaviour. If a control has no testid, add one in the
   same change rather than reaching for a CSS path or a copy string.
4. Asserting on the **persisted** snapshot? Wait for the change, not for the
   snapshot: a seeded row is already on disk when the spec starts, so "a
   snapshot exists" is true immediately and hands you the seed instead of what
   the app just wrote. `persisted(page, predicate)` in
   `tests/e2e/progression.spec.ts` is the pattern.

### Two kinds of spec

`consume.spec.ts` and friends open a surface and assert its material rendered —
cheap, and enough to catch a broken render path. `progression.spec.ts` drives a
phase to completion and asserts what it _changed_: the node's state, the gaps it
spawned, the calibration reading it recorded, the cards it wrote, the snapshot
it persisted. That second kind is the one that catches a refactor of the phase
machine, so a change to `components/atlas/useSpiral.ts` should run it.
