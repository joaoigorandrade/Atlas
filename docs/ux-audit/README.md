# Atlas web on a phone — a UX audit through the Laws of UX

_2026-12-06 · audited against Jon Yablonski's **Laws of UX** (lawsofux.com)_

## Status — what has been applied

The `shots/` are the **before** state. After the audit, these fixes shipped (`web/tests/e2e/mobile_ux.spec.ts` holds them in place):

| Fix                                                                                                                                                                                           | Laws                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A phone's map with nothing selected always shows a **"Next up · <concept> · Begin/Continue →"** plate (`MapInvite`), running the node's own CTA.                                              | Fitts, Flow, Goal-Gradient               |
| **"Session"** opens the selected or next concept's step instead of a "double-click" toast; the fallback toast no longer says double-click.                                                    | Jakob, Fitts                             |
| A finished map opens at a readable zoom on phones (`phoneFocus`) instead of shrinking to 9px seals.                                                                                           | Prägnanz, Fitts                          |
| Plain-language states: Ready to start · In progress · Needs another try · Learned · Locked. The node sheet drops the settlement/relief tags; "Phase spiral" → "Steps".                        | Cognitive Load, Miller, Tesler           |
| Plan drawer: the legend is a folded **Map key** listing only the states the map has; "Calibration" → "Confidence check".                                                                      | Hick, Miller, Occam                      |
| **44px touch targets** for every button on touch screens (an invisible hit area in `globals.css`).                                                                                            | Fitts                                    |
| **12px type floor** on phones (`small()` / `kicker()` in `lib/theme.ts`, ~50 call sites); light `inkFaint` → 4.6:1, `inkGhost` → 3.7:1, `gilt` → 4.4:1; state colours as text via `asText()`. | Aesthetic-Usability, Selective Attention |
| One primary button colour on every surface (Explain was olive, the exam gold); each section's "Continue" is primary.                                                                          | Similarity, Von Restorff                 |
| Explain and Perform show the concept's ladder as a **stepper** at the top (current, done ✓, ahead), replacing the faint bottom strip.                                                         | Goal-Gradient, Uniform Connectedness     |
| Perform's submit row is pinned to the foot of the scroll.                                                                                                                                     | Fitts, Pareto                            |
| Consume: the header exit reads **"Prove it →"** and the section one **"Skip this section"**, so two exits no longer share one name.                                                           | Hick, Occam                              |
| Recap: sections answered before reading are tagged **proved**, and the stat reads "3 proved before reading", not "0 sections read".                                                           | Peak-End                                 |
| Too-broad topic: while offers are up, Start is an unpinned secondary, and a note that repeats its label is dropped.                                                                           | Hick, Von Restorff, Serial Position      |
| Dashboard: a progress plate for the open map; the review deck counts concepts awaiting review instead of a ✓; a zero streak is hidden.                                                        | Goal-Gradient, Zeigarnik, Peak-End       |
| Retain's confidence buttons lose the ↻ ("retry") glyph and are 44px tall; Profile's "Edit profile" joins the engraved type; the home rose is labelled.                                        | Jakob, Similarity                        |

**Deferred on purpose:**

- **Collapsing the state model itself to three.** It is a `lib/curriculum` and iOS change; only the words changed here.
- **A bottom tab bar.** It is a navigation redesign.
- **A first-run coach mark on the map.** The Next-up plate covers most of its job.
- **Explain's empty first screen.**
- **Retain's budget panels.**
- **iOS parity for the new state words and the darker light-scheme inks.** iOS has its own String Catalogue and `Palette`.

## How this was done

- **Device.** A 390 × 844 touch viewport (iPhone 12–15 class), `isMobile`, light scheme.
- **Build.** The `web/` app in fixture mode (`ATLAS_FIXTURES=1`). Content is placeholder prose, so this audit judges **structure, hierarchy, interaction and copy around the content**. It does not judge the generated text itself.
- **Walk.** Welcome → too-broad offer → building → map → node sheet → plan drawer → Consume (pretest, answered check, recap) → Explain → Perform → Retain (front and back) → finished map → mock exam → dashboard → profile → settings.
- **Automated pass.** Every screen was also scanned for:
  - visible interactive elements smaller than 44 × 44 px;
  - the font sizes on screen;
  - horizontal overflow (none was found).
- **Code read.** The tokens in `lib/theme.ts`, the touch handling (`useMapTouch`) and the toast copy were read to confirm what the screenshots suggest.
- **Screenshots.** They are in `shots/`, and each finding references one.

> The dark round **"N"** in the bottom-left of every screenshot is the Next.js dev indicator. It is not part of the app.

---

## Executive summary

Atlas has a strong, coherent aesthetic and a learning flow that is unusually well grounded in learning science:

- it pretests before reading;
- it asks for the answer before showing it;
- it uses confidence-gated recall and FSRS grading;
- it ends with a mock exam.

Several Laws of UX are applied well already:

- **Hick's Law:** a single primary CTA on the node sheet.
- **Doherty Threshold:** streamed map building and streamed prose.
- **Parkinson's Law:** time estimates on phases and on the exam.
- **Jakob's Law:** Anki-style Again / Hard / Good / Easy grades, with their intervals shown.

The problems are concentrated in four places.

1. **The map is a desktop surface on a phone.** It does not tell the learner what to do next.
   - With the node sheet closed, the screen shows no CTA.
   - The "Session" tab replies with a toast telling a touch user to _"double-click a glowing frontier node"_ (`18_session_tab.png`).
   - A finished map zooms out until the city labels are unreadable and the seals are 9 px (`12_map_finished.png`).
2. **There is too much vocabulary.** The learner meets these terms before learning anything:
   - Frontier, Ready, Town, Lowland;
   - Phase spiral;
   - six mastery states;
   - City / Town / Village;
   - Calibration;
   - Session vs Review vs Retain vs Retained.

   This is a Cognitive Load, Miller's Law and Tesler's Law problem.

3. **Small, faint text and small targets throughout.**
   - Kickers are 10–11 px small caps.
   - `inkGhost` text measures **2.2 : 1** contrast on paper, and `gilt` measures **2.8 : 1**.
   - Mode toggles are 22 px tall.
   - Many secondary actions are 14–28 px tall.

   This is a Fitts's Law and Aesthetic-Usability problem: the beauty is currently covering for legibility.

4. **Several screens show competing or contradictory signals.** This is a Von Restorff, Hick's Law and Peak-End problem.
   - **Two "I know this" exits** on the same Consume screen.
   - **Two primaries on the too-broad offer:** a sticky "Start" covers the sub-topic list it competes with.
   - **The recap contradicts itself:** it says _"0 sections read"_, then _"You knew every section"_.
   - **The dashboard's review card** shows a big ✓ next to "1 concept awaiting review".

### The ten fixes with the best return

| #   | Fix                                                                                                                                               | Laws                                     | Effort |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| 1   | Keep a persistent bottom CTA on the map ("Continue · Notation →"). Rewrite the Session tab's toast for touch, or make the tab open the next step. | Fitts, Hick, Goal-Gradient, Jakob        | S      |
| 2   | Set a legibility floor: no text under 12 px on mobile, and no text in `inkGhost` or `gilt` unless it is decorative.                               | Aesthetic-Usability, Selective Attention | S      |
| 3   | Set a 44 px minimum hit area for mode toggles, "Add a source", Try chips, Undo/Suspend, "← Map" and the section jumps.                            | Fitts                                    | S      |
| 4   | Cut the node sheet's badge row to one plain-language status. Move the legend and settlement taxonomy behind a "Key" disclosure.                   | Cognitive Load, Miller, Tesler, Occam    | S      |
| 5   | Give the finished map a minimum zoom on phones, and give the exam invite room above the bottom edge.                                              | Fitts, Prägnanz                          | M      |
| 6   | Keep one "I know this" per screen.                                                                                                                | Hick, Occam                              | XS     |
| 7   | Fix the too-broad offer: hide or disable the sticky Start until a part is chosen, and lift the offers above it.                                   | Hick, Von Restorff, Serial Position      | S      |
| 8   | Rewrite the recap for the "knew everything" case, and drop "SKIPPED" for sections the learner proved.                                             | Peak-End                                 | XS     |
| 9   | Use one name per concept across the UI (Review / Retain / Retained / Guardar / Session).                                                          | Jakob, Similarity, Cognitive Load        | S      |
| 10  | Fill the dashboard's empty half with the day's plan and the next step. Swap the ✓ for a due-count badge.                                          | Zeigarnik, Goal-Gradient, Von Restorff   | M      |

---

## Screen by screen, at a glance

| Screen                         | What works                                                                                                       | What hurts                                                                                                                                                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome (`01`)                 | One question, one box, one CTA. Try chips lower the blank-page cost.                                             | Try chips are 28 px tall and "+ Add a source" is 25 px. The disabled Start is a pale green that reads as a styling choice, not as disabled.                                                                                        |
| Too-broad offer (`03b`)        | It offers parts plus "Just go", a good scope negotiation.                                                        | The sticky **Start** sits on top of the third offer and still looks primary, so it competes with the real choice. Each offer repeats its title as its subtitle ("Stars / Stars").                                                  |
| Building (`03`)                | The map streams in and the copy has personality ("Surveying the territory…").                                    | Nodes show only dot placeholders and there is no progress or count, so the wait is not bounded.                                                                                                                                    |
| Map + node sheet (`04`)        | The sheet opens itself with one primary ("Begin · Consume"), and the ladder is visible.                          | The badge row "FRONTIER · READY · TOWN · LOWLAND" is four jargon terms. The ladder is labelled "Phase spiral" although it is linear. The sheet hides the map it describes.                                                         |
| Map, sheet closed (`05`, `18`) | It is atmospheric.                                                                                               | **No CTA.** The "Plan ⟩" control is 53 × 35 px. The Session tab shows a "double-click" toast. The country lettering ("N O…") is cropped and reads as noise.                                                                        |
| Plan drawer (`19`)             | Next-up list and progress bar.                                                                                   | It stacks: a subject plate, Next up, Territory, Jump to frontier, Calibration, a **six-state legend** and **three settlement types**. That is roughly 12 distinct concepts on one panel.                                           |
| Consume (`07`, `07c`)          | The pretest-first card and its fold-away on a right answer are excellent. Segmented progress plus "≈1 min left". | **"I know this →"** in the header and **"Skip — I know this"** below both lead out. The Own words / Choices toggle is 22 px tall. Section jumps are 14 px tall. "Continue" is a _secondary_ button although it is the main action. |
| Recap (`08b`)                  | It is a clear end-of-phase moment, with takeaways listed.                                                        | "0 sections read" sits next to "You knew every section", and every takeaway is tagged **SKIPPED**. Two CTAs compete in the same green family.                                                                                      |
| Explain (`09`, `09c`)          | One card at a time (chunking). The listener's misconception is the hook.                                         | Roughly 60 % of the first screen is blank. The primary colour changes to olive. The bottom phase strip is about 11 px in `inkGhost`, so it is effectively invisible.                                                               |
| Perform (`10`)                 | The case plus "the steps" checklist is good scaffolding. Write / Draw.                                           | The submit button is below the fold, under a tall textarea. "Show figure" is a 28 px outlined chip.                                                                                                                                |
| Retain (`11`, `11b`)           | Confidence buttons double as "show answer". Grades show their intervals (Anki-like).                             | The ↻ icon on the confidence buttons reads as "retry". "Explain · quick aside" is a purple italic link with an unclear affordance. Budget and Forecast panels push the session down into a scroll.                                 |
| Finished map (`12`)            | A wax-seal "Map complete" invite is the right peak.                                                              | The whole map is fitted to the width: labels are about 7 px and seals 9 × 9 px. The invite's "Start →" is a text link.                                                                                                             |
| Exam setup (`13`)              | Defaults are preselected (10, Medium), the difficulty is explained, and the time is estimated.                   | Gold-on-paper selected states give low-contrast labels.                                                                                                                                                                            |
| Dashboard (`14`)               | The greeting and "Your frontier" next step are good.                                                             | The lower 55 % is empty. A ✓ is shown next to an outstanding review. "0 day streak" is front and centre. The Today / Maps tabs are 32–39 px wide.                                                                                  |
| Profile (`15`)                 | A clean stats grid.                                                                                              | "Edit profile" is set in a sans that no other surface uses here. "Learning profile: 4 concepts" repeats the grid above it.                                                                                                         |

---

## Law by law

Each law gets a verdict:

- ✅ applied well
- ⚠️ partly applied
- ❌ violated

### Heuristics

#### Aesthetic-Usability Effect — ⚠️

_Users perceive aesthetically pleasing design as more usable, and they forgive minor usability issues._

- The old-atlas art direction is distinctive and consistent: rag paper, engraved type, wax seals, relief. This buys real goodwill.
- That goodwill is currently **spent on legibility**. Contrast against `paper #efe6d2`:

  | Token      | Contrast    | Verdict            |
  | ---------- | ----------- | ------------------ |
  | `inkMuted` | 5.3 : 1     | ✅ passes          |
  | `inkFaint` | 3.3 : 1     | ⚠️ large text only |
  | `inkGhost` | **2.2 : 1** | ❌ fails           |
  | `gilt`     | **2.8 : 1** | ❌ fails           |

  `inkFaint` and `inkGhost` together appear in about 110 places in `components/`. The bottom phase strip on Explain and Perform, the "Try" label, the disabled Start, "Back to the map" and the step counters all use the failing tones.

- Kickers are small caps at 10–11 px. Every phase screen has 6–10 such elements in view (font audit). On a phone at arm's length they become texture.
- **Recommendation.**
  - Make `inkGhost` decorative-only (rules, ornaments), and lint for it on text.
  - Set kickers to at least 12 px on mobile, with `letter-spacing` kept.
  - Raise `gilt` text to an `amberInk`-like value (`#94602a`, 4.6 : 1) wherever it carries a label.

#### Doherty Threshold — ✅

_Productivity soars when the computer and user interact at a pace (<400 ms) that ensures neither has to wait on the other._

- The architecture is built for this:
  - a shared content cache;
  - a background warm queue;
  - NDJSON streaming, so the map paints concept by concept and prose arrives token by token;
  - crossfade page turns of about 340 ms.
- The building screen shows the map assembling instead of a spinner (`03`).
- **Gap: the building wait has no bound.** Show "2 of 4 concepts charted". A determinate signal makes a 5–10 s wait feel shorter than an indeterminate one.
- **Gap: the double-tap window.** It is 320 ms (`DOUBLE_TAP_MS`), and with it every single tap on a seal is ambiguous for up to 320 ms. Make sure single-tap selection does not wait on the double-tap timeout. Better, drop double-tap-to-begin on touch (see Fitts).

### Principles

#### Fitts's Law — ❌ (on the map) / ⚠️ (elsewhere)

_The time to acquire a target is a function of the distance to and size of the target._

- **What works.** Full-width primary buttons sit at the bottom of the node sheet (`04`), where the thumb rests.
- **The map seals are 22 px** (`SEAL = 22`), rendered at 18–19 px at phone zoom and at **9 px on the finished map**.
  - The touch handler falls back to `land.at` (the country region), which is a good mitigation: the effective tap target is the whole territory.
  - But nothing tells the learner that, and the visual target stays tiny.
- **Primary action with the sheet closed.** There is none on screen. The learner has to find the "Plan ⟩" chip (53 × 35 px, top-left, the hardest corner to reach one-handed) or tap a seal.
- **Sub-44 px controls**, from the automated audit:

  | Control                        | Size             |
  | ------------------------------ | ---------------- |
  | Own words / Choices toggle     | 74 × 22, 59 × 22 |
  | Section jumps                  | 89 × 14          |
  | "Skip — I know this"           | 88 × 16          |
  | "← Map"                        | 51 × 28          |
  | "+ Add a source"               | 106 × 25         |
  | Try chips                      | 28 tall          |
  | Undo / Suspend card            | 60 × 31, 81 × 31 |
  | Retain confidence buttons      | 37 tall          |
  | Today / Maps folio tabs        | 32–39 wide       |
  | Dashboard "new map"            | 68 × 16          |
  | Settings "← Back"              | 41 × 18          |
  | Top nav Map / Session / Review | 40 tall          |

- **Perform's submit is below the fold**, under a ~300 px textarea (`10`). The most frequent action on the screen is the farthest away.
- **Recommendation.**
  - Apply a `min-height: 44px` hit area (padding or a pseudo-element; the visual size can stay) to every control in the table above.
  - Add a sticky bottom action bar on Perform and on the map.
  - Drop double-tap on touch: one tap selects, and the sheet's button begins.

#### Goal-Gradient Effect — ⚠️

_The tendency to approach a goal increases with proximity to the goal._

- **What works.**
  - Consume has segmented progress with "≈1 min left" (`07`).
  - Retain has a card counter with a progress bar and right/wrong tallies (`11`).
  - The plan drawer has "Territory mastered 25 %".
- **What is missing.**
  - **The across-phase gradient is nearly invisible.** The "Consume · Explain · Perform · Retained" strip at the bottom of Explain and Perform is about 11 px in `inkGhost` (`09`, `10`). The learner cannot feel "3 of 4 done" for the concept.
  - The ladder in the node sheet (`04`) shows it, but only before the session starts.
  - The dashboard (`14`) shows no map-level progress at all.
- **Recommendation.**
  - Promote the phase strip to a legible 4-step stepper in the session header, with the current step filled and earlier steps checked.
  - On the dashboard, show "Linear algebra · 1 of 4 concepts", with a bar.

#### Hick's Law — ⚠️

_The time it takes to make a decision increases with the number and complexity of choices._

- **What works.**
  - The welcome screen is one question.
  - The node sheet has one primary, and "I already know this — prove it" is clearly secondary (`04`).
  - The exam preselects sensible defaults (`13`).
  - The pivot to "one flow" (`PLAN-FLOW.md`) is itself a Hick's-Law decision.
- **Where choices pile up:**
  - **Consume (`07`).** There are 3 ways out on one screen: "← Map", "I know this →" and "Skip — I know this". There are also 2 answer modes and a voice button, all before the learner has read one line.
  - **Too-broad offer (`03b`).** 3–5 sub-topics, "Just go", _and_ a sticky "Start" that remains enabled.
  - **Recap (`08b`).** "Prove it in Perform", "Begin Explain" and "Back to the map", where the first two are near-equal in weight.
  - **Plan drawer (`19`).** Roughly 12 items mixing navigation (Jump to frontier, Calibration) and reference (legend).
- **Recommendation.**
  - Keep one skip per screen: keep the inline "Skip — I know this" next to the section and drop the header button, or the reverse.
  - Disable the sticky Start while offers are shown.
  - Split the plan drawer into "Next up" (actions) and "Key" (collapsed reference).

#### Jakob's Law — ⚠️

_Users spend most of their time on other sites and prefer yours to work the same way._

- **What works.**
  - Bottom sheets for detail.
  - Anki-style grades with intervals (`11b`).
  - The progress bar during a session.
  - The "← Map" back affordance.
- **What breaks.**
  - **"Double-click" on a touch device** (`18`). Mobile users expect a single tap followed by a button.
  - **A top segmented control as primary navigation** (Map / Session / Review). On mobile the convention is a bottom tab bar. "Session" is also not a place but an action, so it behaves unlike its siblings: it toasts instead of navigating.
  - **The compass glyph as "Home"** (`14`, `05`). An icon with no label and a 20 × 20 hit area.
- **Recommendation.**
  - Move to a 3-item bottom bar (Today · Map · Review), or keep the top segmented control but drop "Session" in favour of the map's persistent CTA.
  - Label "Home".

#### Miller's Law — ❌

_The average person can only keep 7 (± 2) items in their working memory._

The plan drawer (`19`) asks the learner to hold all of these at once:

- **6 mastery states:** Frontier, Learning, Shaky, Mastered, Gap, Unknown;
- **3 settlement types:** City "master it", Town "use it", Village "recognise it";
- relief (Lowland), levels (I–III), "Calibration", "Territory".

The node sheet badge (`04`) pulls 4 of them into a single line. That is roughly 15 terms to decode before the product's own phases (4 of them) even start. Several states (Gap, Shaky) are no longer reachable in the one-flow pivot (`PLAN-FLOW.md`: no gaps, no placement), so they are vocabulary for things that no longer happen.

**Recommendation.**

- Collapse the learner-facing state to 3: Not started · In progress · Learned, plus "due for review" as a separate badge, as `PLAN-FLOW` already proposes for learned concepts.
- Keep the cartographic terms as flavour, not as labels the learner must decode.

#### Occam's Razor — ⚠️

_Among competing hypotheses that predict equally well, choose the one with the fewest assumptions._

Elements that do no work on a phone:

| Element                                                    | Problem                             |
| ---------------------------------------------------------- | ----------------------------------- |
| The "Phase spiral" heading                                 | Describes a linear list.            |
| "Linear algebra" kicker plus a subject plate in the drawer | Repeats the subject twice.          |
| Offer subtitle                                             | Echoes the title ("Stars / Stars"). |
| "Learning profile · 4 concepts"                            | Duplicates the stats grid (`15`).   |
| Retain's Budget and Forecast panels under the card         | Sit inside the session flow.        |
| The cropped country lettering on the zoomed map            | Reads as noise ("N O").             |

Each is small. Together they are a large part of why screens feel dense. **Recommendation:** remove these, or move them behind disclosure.

#### Pareto Principle — guidance

_Roughly 80 % of effects come from 20 % of causes._

80 % of a learner's taps are:

1. "continue to the next phase";
2. answering a check or card;
3. "next card / continue".

Optimise those three to perfection: large, bottom, consistent colour, never below the fold. Then spend the remaining effort on the long tail (exam settings, calibration, continents).

#### Postel's Law — ✅

_Be liberal in what you accept, and conservative in what you send._

- **Input is generous.** The topic box accepts a topic, a question or an outline. "+ Add a source" takes a PDF or pasted text. Answers can be typed, chosen or spoken (dictation). Perform accepts writing or drawing.
- **Output is conservative.** A judge only _suggests_ the grade (`AGENTS.md`), and the answer appears before grading.
- **One gap.** Make sure a gesture-free path exists everywhere. Keyboard Enter on seals exists, but on touch the only discoverable route to a node is tapping a tiny seal. The plan drawer's Next-up list is that route; promote it.

#### Peak-End Rule — ⚠️

_People judge an experience largely by how they felt at its peak and at its end._

- **Peaks done well.**
  - "That was Foundations." on the recap (`08b`).
  - The wax-seal "Map complete" invite (`12`).
  - The `markPop` animation when a node changes state.
- **Ends that undercut themselves:**
  - **The recap of a learner who proved every section** reads "**0 sections read**" and tags every takeaway **SKIPPED**. The learner did the best possible thing, and the end-state frames it as absence.
  - **The dashboard's first visible stat** is "**0 day streak**" (`14`, top-right; also the map top bar). That is a loss frame on every visit until the habit forms.
  - **The finished map** (`12`) is the product's peak, and it renders as an illegible strip.
- **Recommendation.**
  - On the recap, write "Proved 3 of 3 sections — straight to Perform".
  - Hide the streak until it is at least 1, or show "Start a streak today".
  - Give the completed map a celebratory framing: a zoom that shows the cities' names and the seal pressed onto the map.

#### Tesler's Law — ⚠️

_Every system has an irreducible amount of complexity; the question is who carries it._

- Atlas moves a lot of complexity to the system. FSRS scheduling, phase order and the "owed" next phase (`enterOwedPhase`) are all decided for the learner. ✅
- It then **hands the model back to the learner as vocabulary**:
  - state legends;
  - settlement tiers;
  - "Calibration";
  - "FSRS forecast" (`11b`: "RETENTION HEALTH · FSRS FORECAST").
- **Recommendation.** Keep the system's complexity inside the system. "FSRS" and "Calibration" belong in an advanced view, not on the session screen.

### Gestalt

#### Law of Common Region — ✅

_Elements are perceived as groups if they share an area with a clearly defined boundary._

- Plates (double-ruled cards) group things consistently: the check card, the Explain card, the exam setup, the retain card.
- One misuse is on Retain (`11`). "Today's budget" and "Retention health" use the same plate style as the card itself, so they read as part of the task. Render them in a quieter, borderless style, or behind a disclosure.

#### Law of Proximity — ⚠️

_Objects near each other tend to be grouped together._

- **Consume (`07`).** "Skip — I know this" sits on the section-title row, far from the header "I know this →". They are the same function and far apart; the section jump bar is right next to it.
- **Retain (`11`).** "Undo" and "Suspend card" float between the card and the budget panel, equidistant from both, so their scope is unclear.
- **Dashboard (`14`).** The review card is laid beside the frontier card with no shared header, so they read as unrelated scraps rather than as "today's plan".

#### Law of Prägnanz — ⚠️

_People perceive ambiguous or complex images in the simplest form possible._

- **The map at phone zoom** (`05`). The learner sees one pink blob, a tiny dot and huge cropped letters. The simplest reading is "a decorative background", not "the thing I navigate".
- **The finished map** (`12`). It reads as one strip.
- **Recommendation.**
  - Draw a visible, thick route line between cities (the frontier trail is already in the code).
  - Keep labels at least 12 px at any zoom.
  - Constrain the minimum zoom so at most 2–3 cities are on screen, with a "whole map" overview toggle.

#### Law of Similarity — ⚠️

_The eye perceives similar elements as a complete picture, shape or group, even when they are separated._

The primary button changes colour on every surface:

| Surface              | Primary colour                          |
| -------------------- | --------------------------------------- |
| Node sheet and recap | green                                   |
| Explain              | olive                                   |
| Exam                 | gold                                    |
| Consume "Continue"   | secondary outlined (not primary at all) |

The per-phase colour is deliberate, but it breaks the learned "this is the button that moves me forward". Separately, the "Edit profile" button is set in sans on a serif page (`15`).

**Recommendation.** Keep one primary style everywhere. Express the phase identity in the header kicker or the stepper, not in the CTA.

#### Law of Uniform Connectedness — ⚠️

_Visually connected elements are perceived as more related than elements with no connection._

- The node-sheet ladder uses a connected line (`04`). ✅
- The in-session phase strip is just a dotted text list (`09`). Make it a connected stepper.
- On the map, prerequisite edges are faint dashed lines, so the "path" that should pull the eye barely registers (`18`).

### Cognitive biases

#### Selective Attention — ❌

_People focus on a subset of the stimuli in their environment, usually the ones related to their goals._

- Kickers, faint text and ornaments make up a large share of each screen, and learners will learn to ignore them, banner-blindness style.
- The risk is that **useful signals use the same style as decoration**:
  - "≈1 min left";
  - "Card 1 of 2";
  - the phase strip;
  - "About 15 min";
  - "Back to the map".
- **Recommendation.** Reserve small caps plus faint ink for _pure_ decoration. Anything a learner needs to act on gets body-size, body-contrast text.

#### Serial Position Effect — ⚠️

_Users best remember the first and last items in a series._

- The top bar puts the decorative compass first and the profile last. The two most memorable slots go to the least-used items, and "Review", the daily habit, sits in the middle.
- On the too-broad offer (`03b`), "Just go" is last, which is good for recall, but it is covered by the sticky Start.
- In the plan drawer, the actionable "Next up" is near the top ✅, but the end of the panel is the legend, which gets the "last" slot without having earned it.

#### Von Restorff Effect — ⚠️

_When multiple similar objects are present, the one that differs most is the most likely to be remembered._

- **Used well.** The single solid green CTA on the node sheet. The wax seal on the finished map.
- **Misused:**
  - **Dashboard (`14`).** The most distinctive element on the review card is a large ✓, a "done" signal, while the text says a review is waiting.
  - **Recap (`08b`).** The most distinctive element is "prove it in Perform", which skips Explain. That is a valid path, but it is a jump the flow design calls optional.
  - **Retain (`11b`).** "Explain · quick aside" is the only purple element on the screen, so it draws the eye away from the grade row.

#### Zeigarnik Effect — ⚠️

_People remember uncompleted or interrupted tasks better than completed tasks._

- **What works.**
  - The dashboard's "Your frontier — Notation — Open the map →" is exactly a Zeigarnik hook.
  - The Consume pass resumes where it stopped.
  - The exam paper resumes after a reload.
- **What is missing.**
  - **Mid-phase state on the dashboard.** "You're halfway through Explain on Foundations" would be a stronger hook than "the next concept".
  - **Any open-loop indicator on the map itself.** A half-done concept should look half-done: a partial ring on the seal.

### Cognitive load and memory

#### Cognitive Load — ❌

_The amount of mental resources needed to understand and interact with an interface._

Extraneous load is the theme of this audit. A first-time learner faces all of these in the first 30 seconds after building:

| Source                                                                                    | Where |
| ----------------------------------------------------------------------------------------- | ----- |
| 4 badge terms                                                                             | `04`  |
| a "Phase spiral" with 4 product-vocabulary phase names (English even in pt-BR, by design) | `04`  |
| 3 top tabs, one of which does not navigate                                                | `18`  |
| a pannable, pinchable map with cropped lettering                                          | `05`  |
| Consume with 3 exits, 2 modes and voice                                                   | `07`  |

The germane load, the actual learning, is excellent. Every reduction in extraneous load directly frees capacity for it.

#### Chunking — ✅

_Breaking information into meaningful groups._

- Consume is chunked into sections, each with one check.
- Explain reveals one card at a time.
- Perform lists "the steps" (3 numbered steps).
- Retain shows one card at a time.

This is the app's strongest law. One caveat: Explain's chunk (`09`) uses about 40 % of the screen and leaves 60 % blank. Show the listener's line or the next card's heading as a preview, so the screen reads as a sequence and not as an unfinished page.

#### Working Memory — ⚠️

_A cognitive system that temporarily holds and manipulates the information needed to complete tasks._

- Explain deliberately "works from it without letting you look back", which is a desired difficulty and fine pedagogically.
- But the UI also makes the learner _remember UI state_:
  - which phase comes next (the strip is invisible);
  - what "Shaky" or "Town" meant;
  - which of the two "I know this" exits does what.
- **Recommendation.** Make the interface carry this: a visible stepper, plain-language states, and one exit.

### Behaviour

#### Flow — ⚠️

_The mental state of being fully immersed, with energized focus and enjoyment._

- **Good.** Inside a phase the app is a calm single column with immediate feedback ("Yes — that is the point of the section"), automatic hand-offs between phases, and no chrome.
- **Flow breaks** at every return to the map:
  - no CTA when the sheet is closed;
  - a desktop toast;
  - a zoom level that hides the next city.

  The hand-off logic exists (`enterOwedPhase`). The map should **always** show "Continue · Next concept" as a sticky bar so the learner never has to re-orient.

#### Paradox of the Active User — ⚠️

_Users never read manuals; they start using the software immediately._

- Learners will not open the plan drawer to learn the legend, and they will not discover pinch-to-see-more on the map.
- The app currently relies on both. The "Try" chips on the welcome screen are the right instinct, teaching by doing.
- **Recommendation.** Do the same on the map: a one-time coach mark ("Tap a city to open it — or just hit Continue") the first time the sheet is dismissed.

#### Parkinson's Law — ✅

_Any task will inflate until all of the available time is spent._

Time boxes are shown and short:

- "≈1 min left" (Consume);
- "~2 min" (recap);
- "About 15 min" (exam);
- "Today's review · 8 min" with "stop whenever you like" (Retain).

The daily-budget framing is exactly right. Keep it, and make it legible (see Selective Attention).

---

## Recommended sequence

**Week 1 — quick wins (copy and tokens, no new components)**

1. Rewrite `sessionHint` for touch (`lib/toastCopy.ts`, both languages), or route the Session tab to the selected or frontier node's primary action.
2. Set a mobile text floor of 12 px. Restrict `inkGhost` to non-text. Darken `gilt` labels.
3. Give the hit areas in the Fitts table at least 44 px.
4. Keep one "I know this" on Consume.
5. Fix the recap copy for the all-proved case, and drop "SKIPPED" on proved sections.
6. Hide "0 day streak". Replace the review card's ✓ with the due count.

**Weeks 2–3 — structural**

7. Add a persistent bottom CTA bar on the map, driven by the same `onPrimaryAction` as the node sheet.
8. Add a legible 4-step stepper in the session header, replacing the bottom phase strip.
9. Use one primary button colour across phases.
10. On the too-broad offer, hide or disable Start while offers are shown, and drop the duplicated subtitles.
11. Sticky submit on Perform.

**Later — model and vocabulary**

12. Collapse the learner-facing states to 3 plus "due". Move the legend and settlement taxonomy behind a "Key".
13. Give the map a minimum zoom on phones, readable labels at every zoom, a stronger route line, and a celebratory finished-map view.
14. Turn the dashboard into "Today": the in-progress phase (Zeigarnik), the due cards, and progress per map.

---

### Appendix — automated audit, controls under 44 px (by screen)

Background map seals were counted under open sheets and are omitted here.

- **Welcome:**
  - Add a source: 106 × 25
  - four Try chips: 28 tall
- **Map:**
  - Atlas/home: 20 × 20
  - Map / Session / Review: 40 tall
  - streak: 25 × 17
  - profile: 32 × 32
  - Plan ⟩: 53 × 35
  - phase rows in the sheet: 354 × 40
- **Consume:**
  - ← Map: 51 × 28
  - I know this →: 115 × 28
  - three section jumps: 89 × 14
  - Skip — I know this: 88 × 16
  - Own words / Choices: 74 × 22, 59 × 22
  - dictation: 34 × 34
  - Show full section →: 93 × 16
- **Recap:** Back to the map: 84 × 18
- **Explain / Perform:**
  - exit: 51 × 28
  - mode toggles: 22 tall
  - Show figure: 114 × 28
  - Write / Draw: 69 × 32, 63 × 32
- **Retain:**
  - confidence buttons: 37 tall
  - Undo: 60 × 31
  - Suspend: 81 × 31
  - Explain · quick aside: 130 × 32
- **Exam setup:**
  - size buttons: 65 × 43
  - difficulty buttons: 89 × 43
- **Dashboard:**
  - avatar: 34 × 34
  - Today / Maps: 39 × 41, 32 × 41
  - new map: 68 × 16
  - exclude topic: 22 × 22
- **Profile:**
  - ← Home: 57 × 28
  - Edit profile: 108 × 42
- **Settings:**
  - ← Back: 41 × 18
  - country: 152 × 40
  - daily-target chips: about 77 × 42
