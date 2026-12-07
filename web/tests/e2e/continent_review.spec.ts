import { expect, test, type APIRequestContext } from "@playwright/test";
import { FIRST_NODE, openRun } from "./helpers";

// A continent's deck opens one Review pass over all of its maps: their due
// cards sorted together, and every grade written back to its own map.

const SEED = "/api/test/seed";
type Rows = Array<Record<string, unknown>>;

const DAY = 86_400_000;
/** A never-reviewed card, due since `daysAgo`. */
const cardRow = (topicId: string, id: string, front: string, daysAgo: number) => {
  const due = new Date(Date.now() - daysAgo * DAY).toISOString();
  const fsrs = {
    due,
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: 0,
  };
  return {
    topic_id: topicId,
    id,
    user_id: "fixture-user",
    node_id: FIRST_NODE,
    type: "recall",
    source: "Retain",
    content: { front, back: `${front} — back` },
    fsrs,
    due,
    suspended: false,
  };
};

async function tables(request: APIRequestContext): Promise<Record<string, Rows>> {
  const res = await request.get(SEED);
  return ((await res.json()) as { tables: Record<string, Rows> }).tables;
}

test("continent: one review pass sorts and grades the cards of every map", async ({
  page: builder,
  context,
}) => {
  await openRun(builder, { [FIRST_NODE]: "mastered" });
  // A new tab lands on the dashboard, where the continent is.
  const page = await context.newPage();
  const t = await tables(page.request);
  const [first] = t.topics;
  const a = String(first.id);
  const b = "00000000-0000-4000-8000-00000000000b";
  const user = first.user_id;

  // A second map: every row of the first, under another id and subject.
  const copy: Record<string, Rows> = {};
  for (const [name, rows] of Object.entries(t)) {
    if (name === "cards") continue;
    copy[name] = [
      ...rows,
      ...rows
        .filter((r) => (name === "topics" ? r.id === a : r.topic_id === a))
        .map((r) =>
          name === "topics"
            ? { ...r, id: b, subject: "Second map" }
            : { ...r, topic_id: b },
        ),
    ];
  }
  copy.continents = [{ id: "c1", user_id: user, name: "Sciences", scopes: [] }];
  copy.topics = copy.topics.map((r) =>
    r.id === a || r.id === b ? { ...r, continent_id: "c1" } : r,
  );
  // The same card ids on both maps, and the oldest due card on the second.
  copy.cards = [
    { ...cardRow(a, "r1", "Alpha one", 1), user_id: user },
    { ...cardRow(a, "r2", "Alpha two", 3), user_id: user },
    { ...cardRow(b, "r1", "Beta one", 5), user_id: user },
    { ...cardRow(b, "r2", "Beta two", 2), user_id: user },
  ];
  await page.request.delete(SEED);
  expect((await page.request.post(SEED, { data: { tables: copy } })).ok()).toBeTruthy();

  await page.goto("/");
  const app = page.getByTestId("app");
  await expect(app).toHaveAttribute("data-hydrated", "1");
  await expect(app).toHaveAttribute("data-screen", "dashboard");
  await expect(page.locator("html[data-turn]")).toHaveCount(0);
  await page
    .locator('[data-testid="action-open-continent"][data-continent="Sciences"]')
    .click({ force: true });
  await expect(app).toHaveAttribute("data-screen", "continent");

  // Beside the chart (desktop) the deck stands above the maps.
  const deck = page.getByTestId("continent-review");
  await expect(deck).toContainText("4");
  await expect(page.locator("html[data-turn]")).toHaveCount(0);
  await deck.locator(".at-deck").click();
  await expect(app).toHaveAttribute("data-sheet", "review");

  // Oldest due first, across maps: Beta one, Alpha two, Beta two, Alpha one.
  const sheet = page.getByTestId("phase-retain");
  const seen: string[] = [];
  for (let i = 0; i < 4; i++) {
    const body = sheet.getByTestId("card-body");
    await expect(body).toBeVisible();
    seen.push((await body.innerText()).trim().split("\n")[0]);
    await sheet.getByTestId("action-sure-1").click();
    await sheet.getByTestId("action-grade-easy").click();
  }
  expect(seen.map((s) => s.match(/(Alpha|Beta) (one|two)/)?.[0])).toEqual([
    "Beta one",
    "Alpha two",
    "Beta two",
    "Alpha one",
  ]);

  // The pass goes back to the continent it was opened from.
  await page.getByText(/← Continent/).click();
  await expect(app).toHaveAttribute("data-screen", "continent");

  // Every grade reached its own map.
  await expect(async () => {
    const cards = (await tables(page.request)).cards;
    expect(cards.filter((c) => (c.fsrs as { reps: number }).reps > 0)).toHaveLength(4);
  }).toPass({ timeout: 10_000 });
});
