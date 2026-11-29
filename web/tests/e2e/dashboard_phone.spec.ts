// The dashboard on a phone: its sections are folios side by side, reached by a
// swipe or the tab bar, and none of them scrolls down — the whole point of the
// layout. 375×667 is the shortest common phone (an iPhone SE).

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openRun } from "./helpers";

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

const SEED = "/api/test/seed";

test("phone: the dashboard is folios that each fit the screen", async ({
  page,
  context,
}) => {
  await openRun(page);
  // Two more maps beside the built one: a grid on Mapas, and a shelf to page to.
  const rows = async (table: string) =>
    (
      (await (await page.request.get(`${SEED}?table=${table}`)).json()) as {
        rows: Array<Record<string, unknown>>;
      }
    ).rows;
  const [topic] = await rows("topics");
  const nodes = (await rows("nodes")).filter((n) => n.topic_id === topic.id);
  for (const n of [2, 3]) {
    const id = randomUUID();
    const res = await page.request.post(SEED, {
      data: {
        tables: {
          topics: [{ ...topic, id, subject: `${topic.subject} ${n}` }],
          nodes: nodes.map((node) => ({ ...node, topic_id: id })),
        },
      },
    });
    expect(res.ok()).toBeTruthy();
  }

  // A fresh tab lands on the dashboard (lib/landing.ts).
  const phone = await context.newPage();
  await phone.goto("/");
  await expect(phone.getByTestId("app")).toHaveAttribute("data-screen", "dashboard");

  const folios = phone.getByRole("tabpanel");
  await expect(folios).toHaveCount(3);
  for (const folio of await folios.all()) {
    const { scroll, client } = await folio.evaluate((el) => ({
      scroll: el.scrollHeight,
      client: el.clientHeight,
    }));
    expect(scroll, "a folio scrolls down").toBeLessThanOrEqual(client);
  }

  const today = phone.getByTestId("action-folio-today");
  const maps = phone.getByTestId("action-folio-maps");
  await expect(today).toHaveAttribute("aria-selected", "true");
  await maps.click();
  await expect(maps).toHaveAttribute("aria-selected", "true");
  await expect(today).toHaveAttribute("aria-selected", "false");
  await expect(phone.getByTestId("action-new-map")).toBeInViewport();
});
