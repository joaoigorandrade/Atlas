# Atlas

Atlas teaches a topic as a small map of concepts. Type what you want to learn, and it draws one to four concepts in the order they build on each other. You work through each one, sit a mock exam, and keep what you learned with spaced review.

It runs on the web and as a native iOS app, in English and Brazilian Portuguese. The learning content is written by AI for each topic.

## How it works

Every concept goes through the same four phases:

| Phase       | What the learner does                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| **Consume** | Reads a short lesson in sections. Each section asks its question first, so what you already know is quick. |
| **Explain** | Sees how to explain the idea well, then picks the reply that clears up a listener's confusion.             |
| **Perform** | Works through a real case, in writing or by drawing, and is judged step by step.                           |
| **Retain**  | Reviews cards on the concept, graded Again, Hard, Good or Easy and scheduled with FSRS.                    |

- **A concept is learned when its Perform passes.** Retain is tracked separately: a concept earns "Retained" when a card is recalled after at least seven days unseen.
- **A finished map opens a mock exam.** The learner picks its size and difficulty, 70% passes, and each missed question becomes a review card.
- **A learned concept can go deeper.** Some concepts offer levels II and III, which run the same four phases on harder material. They are optional and never count against the map.
- **Broad topics are split.** If a topic needs more than four concepts, Atlas offers parts of it to choose from, or builds just the essentials.

Learners can also:

- base a map on their own PDF, TXT or Markdown file;
- group related maps into a _continent_ and review them as one deck;
- ask about a highlighted passage, or see a section simplified, as an example or as an analogy;
- dictate answers and, when configured, have lessons read aloud;
- export maps as JSON, and cards as JSON or CSV.

Not every extra is on both clients. The design and what is still to be built are in [`docs/PLAN-FLOW.md`](docs/PLAN-FLOW.md).

## Repository layout

| Folder                 | Contents                                                             |
| ---------------------- | -------------------------------------------------------------------- |
| [`web/`](web/)         | The Next.js app: the web client and the API that both clients use    |
| [`ios/`](ios/)         | The SwiftUI app                                                      |
| [`backend/`](backend/) | Supabase migrations and operational SQL                              |
| [`docs/`](docs/)       | Product design, storage contract, testing guide, research and audits |

## Run the web app

You need Node.js 22 and npm. Run every `npm` command from `web/`.

```bash
git clone https://github.com/joaoigorandrade/Atlas.git
cd Atlas/web
npm ci
```

### Without any accounts or keys

Fixture mode replaces the AI, sign-in and database with fixed sample data, so it is free and instant:

```bash
SUPABASE_URL=https://placeholder.supabase.co \
SUPABASE_PUBLISHABLE_KEY=sb_publishable_placeholder \
ATLAS_FIXTURES=1 npm run dev
```

Open <http://localhost:3000>. Data is lost when the server restarts. Never set `ATLAS_FIXTURES` in production.

### With real accounts and AI

1. Create a Supabase project and apply the files in [`backend/supabase/migrations/`](backend/supabase/migrations/) in filename order. On a database that already has data, review them and back up first: some migrations delete data.
2. In Supabase Auth, enable email and password sign-in, and allow `http://localhost:3000/auth/confirm` as a redirect URL. Add your deployed URL too.
3. Copy the settings template and fill in the values below:

   ```bash
   cp .env.example .env.local
   ```

   | Variable                   | Purpose                                                                                                   |
   | -------------------------- | --------------------------------------------------------------------------------------------------------- |
   | `OPENROUTER_API_KEY`       | Writes and judges all learning content                                                                    |
   | `SUPABASE_URL`             | Your Supabase project                                                                                     |
   | `SUPABASE_PUBLISHABLE_KEY` | Public client key; row-level security controls access                                                     |
   | `SUPABASE_SECRET_KEY`      | Server only. Needed for shared caches, example images, full account deletion, reminders and the cost page |

4. Run `npm run dev`.

> [!WARNING]
> Atlas has no per-user quota or spending limit. Anyone who can sign up can spend your AI credit, so set a limit with your providers before opening it to the public.

### Optional settings

| Variables                                                   | Purpose                                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `OPENROUTER_MODEL`                                          | Content model (default `deepseek/deepseek-chat`)                                 |
| `OPENROUTER_JUDGE_MODEL`, `OPENROUTER_FALLBACK_MODEL`       | A separate judging model, and models to try when the first fails                 |
| `OPENROUTER_IMAGE_MODEL`                                    | Model for example images; `off` disables them                                    |
| `DECIDE_MODEL`                                              | Fast decision model used for verdicts and other fixed choices; `off` disables it |
| `SPEECHIFY_API_KEY`                                         | Turns on read-aloud; without it the control is hidden                            |
| `ADMIN_EMAILS`                                              | Comma-separated emails that may open `/admin/costs`                              |
| `CRON_SECRET`, `RESEND_API_KEY`, `REMINDER_FROM`, `APP_URL` | Daily reminder emails. `CRON_SECRET` is also needed for the daily cache cleanup  |

[`web/.env.example`](web/.env.example) describes these and further overrides.

### Deploy

The web app and API deploy together on Vercel, with the project's Root Directory set to `web`. Set the environment variables before building, because some are compiled into the browser bundle. The daily job is defined in [`web/vercel.json`](web/vercel.json).

## Run the iOS app

You need macOS, Xcode with Swift 6.2 and the iOS 26 SDK, and [Tuist](https://tuist.dev). From the repository root:

```bash
cp ios/AtlasKit/Sources/AtlasKit/Data/Secrets.example.swift.txt \
   ios/AtlasKit/Sources/AtlasKit/Data/Secrets.swift
```

Fill in the Supabase URL and **publishable** key in `Secrets.swift`. Git ignores this file, but it is compiled into the app, so never put a secret or AI key in it. Also allow `atlas://auth/confirm` as a redirect URL in Supabase.

```bash
cd ios
make open     # generate the project and open it in Xcode
make run      # or build and launch on a booted simulator
```

The app uses the deployed backend set in [`ios/Project.swift`](ios/Project.swift). To use a local server in the simulator:

```bash
TUIST_ATLAS_BASE_URL=http://localhost:3000 make open
```

The backend and `Secrets.swift` must point to the same Supabase project.

## Architecture

- **Web and API:** Next.js 15 (App Router), React 19 and strict TypeScript, styled with design tokens and no UI framework.
- **iOS:** Swift 6 and SwiftUI. It signs in with Supabase directly and gets everything else from the web app's API.
- **Data:** Supabase Auth and Postgres, with row-level security on learner data.
- **AI:** all calls go through the server to OpenRouter. Responses are validated, and longer ones stream to the screen as they are written.
- **Review:** scheduling uses `ts-fsrs` on the server, so both clients share it.

Generated content is cached so that screens rarely wait for a model. A shared cache reuses content between learners, each map keeps its own copy, and clients prepare upcoming phases in the background. [`docs/CONTENT-STORAGE.md`](docs/CONTENT-STORAGE.md) explains the rules.

The API lives in [`web/app/api/`](web/app/api/): `/api/generate` creates content, `/api/v1` reads and saves learner data, and `/api/health` is a public status check.

## Test and contribute

Run these from `web/` before pushing. CI runs the same checks, with a coverage minimum on the unit tests:

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run size      # keeps files under their line limits
npm run build
npm run e2e       # browser tests in fixture mode
```

The first browser test run needs `npx playwright install chromium`. `npm run eval` tests judging against live models, so it needs a key and costs money.

**CI does not check iOS.** From `ios/`, run `make build`, `make test` (with a simulator booted) and `make strings`.

Before making changes, read:

- [`AGENTS.md`](AGENTS.md): conventions and architecture rules, for people and coding agents
- [`ios/AGENTS.md`](ios/AGENTS.md): rules for the iOS app
- [`docs/AGENT-TESTING.md`](docs/AGENT-TESTING.md): driving and testing the app in a browser

All interface text ships in both English and Brazilian Portuguese.
