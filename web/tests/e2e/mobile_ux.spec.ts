// The phone fixes from the Laws-of-UX audit (docs/ux-audit/README.md), held in
// place: the map always offers the next step, "Session" acts instead of
// telling a touchscreen to double-click, a phase shows its ladder as a stepper
// and keeps its main action on screen, and nothing drawn small is too small to
// hit.

import { expect, test, type Page } from "@playwright/test";
import {
  FIRST_NODE,
  SECOND_NODE,
  answerCheck,
  clearRuns,
  openPhase,
  openRun,
} from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/** Visible controls whose hit area — the box or its `::before` slop — is under
 *  44px on either side. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const els = document.querySelectorAll<HTMLElement>(
      "[data-screen] button, [data-screen] [role=button], [data-screen] summary",
    );
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
      // Hidden under a sheet: not something a finger can reach.
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !(el === hit || el.contains(hit))) continue;
      const slop = getComputedStyle(el, "::before");
      const w = Math.max(r.width, parseFloat(slop.width) || 0);
      const h = Math.max(r.height, parseFloat(slop.height) || 0);
      if (w < 44 || h < 44)
        out.push(`${Math.round(w)}x${Math.round(h)} ${el.textContent}`);
    }
    return out;
  });
}

test("phone map: a closed sheet still offers the next step, and Session opens it", async ({
  page,
}) => {
  await openRun(page, { [FIRST_NODE]: "frontier" });
  const next = page.getByTestId("action-next-open");
  await expect(next).toBeVisible();
  await expect(next).toContainText("Foundations");
  // Inside the screen, where a thumb reaches.
  const box = (await next.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(await smallTargets(page)).toEqual([]);

  await next.click();
  await expect(page.getByTestId("phase-consume")).toBeVisible();

  // "Session" with nothing selected opens the next step too.
  await openRun(page, { [FIRST_NODE]: "frontier" });
  await page.getByRole("button", { name: /^(Session|Sessão)$/ }).click();
  await expect(page.getByTestId("phase-consume")).toBeVisible();
});

test("phone map: a selected concept replaces the plate with its own sheet", async ({
  page,
}) => {
  await openRun(page, { [FIRST_NODE]: "frontier" });
  await page.getByTestId(`node-${FIRST_NODE}`).press("Enter");
  await expect(page.getByTestId("panel-node")).toHaveAttribute("data-node", FIRST_NODE);
  await expect(page.getByTestId("action-next-open")).toHaveCount(0);
  // Plain words, no settlement jargon in the sheet's status line.
  await expect(page.getByTestId("panel-node")).toContainText("Ready to start");
  await expect(page.getByTestId("panel-node")).not.toContainText("Lowland");
});

test("phone phase: a stepper on top, the main action on screen", async ({ page }) => {
  await openRun(page, { [FIRST_NODE]: "shaky" });
  await openPhase(page, FIRST_NODE, "perform");
  const sheet = page.getByTestId("phase-perform");
  await expect(sheet).toBeVisible();
  const stepper = sheet.getByTestId("phase-stepper");
  await expect(stepper).toBeVisible();
  await expect(stepper.locator("[aria-current=step]")).toContainText("Perform");
  const submit = sheet.getByTestId("action-submit");
  const box = (await submit.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
});

test("phone recap: sections answered before reading are proved, not skipped", async ({
  page,
}) => {
  await openRun(page, { [FIRST_NODE]: "frontier" });
  await openPhase(page, FIRST_NODE, "consume");
  const sheet = page.getByTestId("phase-consume");
  for (let i = 0; i < 3; i++) {
    await answerCheck(page, 1);
    await sheet.getByTestId(i === 2 ? "action-finish" : "action-continue").click();
  }
  const recap = page.getByTestId("phase-consume-recap");
  await expect(recap).toBeVisible();
  await expect(recap).not.toContainText(/0 sections read/i);
  await expect(recap).not.toContainText(/skipped/i);
  await expect(recap).toContainText(/proved/i);
});

test("phone dashboard: progress shown, no zero streak, review counts what waits", async ({
  page,
}) => {
  await openRun(page, { [FIRST_NODE]: "mastered", [SECOND_NODE]: "frontier" });
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/");
  await expect(page.getByTestId("app")).toHaveAttribute("data-screen", "dashboard");
  await expect(page.getByTestId("dashboard-progress")).toBeVisible();
  await expect(page.getByText(/day streak/i)).toHaveCount(0);
  // One concept learned and not yet reviewed: a count, not a "done" tick.
  await expect(page.locator(".at-deck-face")).not.toContainText("✓");
});

test("phone welcome: offers for a broad topic aren't covered by Start", async ({
  page,
}) => {
  await clearRuns(page.request);
  await page.goto("/");
  await page.getByTestId("field-topic").fill("Everything");
  await page.getByTestId("action-build").click();
  const justGo = page.getByTestId("action-just-go");
  await expect(justGo).toBeVisible();
  const start = page.getByTestId("action-build");
  await expect(start).not.toHaveCSS("position", "sticky");
  expect(await smallTargets(page)).toEqual([]);
});
