import { expect, test, type Page } from "@playwright/test";
import { answerCheck, FIRST_NODE, openPhase, openRun, placeBet } from "./helpers";

/**
 * The fixture reading names no spine items, so each section is told here which
 * one it covers, on every road a reading arrives by.
 */
async function coverSections(page: Page): Promise<void> {
  await page.route(
    /\/api\/(generate|content|v1\/topics\/[^/]+\/content)(\?|$)/,
    async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace(
        /"kicker":"([1-3]) ·/g,
        (all, n: string) => `"covers":["K${n}"],${all}`,
      );
      await route.fulfill({ response: res, body });
    },
  );
}

async function guess(page: Page, option: number): Promise<void> {
  const sheet = page.getByTestId("phase-consume");
  await sheet.getByTestId("action-mode-choices").last().click();
  await sheet
    .locator(`[data-testid="action-check-${option}"]:not([disabled])`)
    .last()
    .click();
  await placeBet(sheet);
}

test("spine: the field card keeps what a concept holds, and what was shown of it", async ({
  page,
}) => {
  await coverSections(page);
  await openRun(page, { [FIRST_NODE]: "frontier" });

  // Before the reading: how much there is, and nothing its questions ask.
  await page.getByTestId(`node-${FIRST_NODE}`).press("Enter");
  const panel = page.getByTestId("panel-node");
  await expect(panel).toHaveAttribute("data-node", FIRST_NODE);
  const toggle = panel.getByTestId("action-spine-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(panel.getByTestId("panel-spine")).toContainText("3 key ideas");
  await expect(panel.getByTestId("spine-K1")).toHaveCount(0);
  await expect(panel.getByTestId("panel-spine")).not.toContainText(
    "only works for the taught example",
  );

  // Known, then missed twice (the guess and the check at its end), then known.
  await openPhase(page, FIRST_NODE, "consume");
  const sheet = page.getByTestId("phase-consume");
  await guess(page, 1);
  await sheet.getByTestId("action-continue").click();
  await guess(page, 0);
  await answerCheck(page, 0);
  await sheet.getByTestId("action-continue").click();
  await guess(page, 1);
  await sheet.getByTestId("action-finish").click();
  await page.getByTestId("phase-consume-recap").waitFor();
  await page.getByRole("button", { name: "Back to the map" }).click();
  await expect(page.getByTestId("app")).toHaveAttribute("data-screen", "map");

  const ledger = async () => {
    const open = panel.getByTestId("action-spine-toggle");
    if ((await open.getAttribute("aria-expanded")) === "false") await open.click();
    await expect(panel.getByTestId("spine-K1")).toHaveAttribute("data-standing", "held");
    await expect(panel.getByTestId("spine-K2")).toHaveAttribute(
      "data-standing",
      "missed",
    );
    await expect(panel.getByTestId("spine-K3")).toHaveAttribute("data-standing", "held");
    await expect(panel.getByTestId("spine-M1")).toHaveAttribute(
      "data-standing",
      "untested",
    );
    await expect(panel.getByTestId("panel-spine")).toContainText("Common traps");
  };
  await ledger();

  // The attempts log carries the same signals, for the exam's weighting.
  const logged = async () => {
    const res = await page.request.get("/api/test/seed?table=phase_attempts");
    const { rows } = (await res.json()) as {
      rows: { phase: string; detail: { signals?: unknown } }[];
    };
    return rows.find((r) => r.phase === "consume")?.detail.signals;
  };
  await expect.poll(logged, { timeout: 30_000 }).toEqual([
    { phase: "consume", spine: ["K1"], passed: true },
    { phase: "consume", spine: ["K2"], passed: false },
    { phase: "consume", spine: ["K3"], passed: true },
  ]);

  // …and it is still there tomorrow.
  await page.waitForTimeout(2_000); // the debounced save
  await page.reload();
  await expect(page.getByTestId("app")).toHaveAttribute("data-hydrated", "1");
  await page.getByTestId(`node-${FIRST_NODE}`).press("Enter");
  await ledger();
});
