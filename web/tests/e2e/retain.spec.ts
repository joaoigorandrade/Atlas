import { expect, test } from "@playwright/test";
import { FIRST_NODE, openPhase, openRun, SECOND_NODE } from "./helpers";

test("retain: the day's queue is built from learned nodes", async ({ page }) => {
  await openRun(page, { [FIRST_NODE]: "mastered", [SECOND_NODE]: "mastered" });
  await openPhase(page, FIRST_NODE, "retain");

  const sheet = page.getByTestId("phase-retain");
  await expect(sheet).toBeVisible();
  // The queue is generated against the run's own learned nodes — a card naming
  // a node this run never learned is content the reducer drops, so a card on
  // screen means the queue kept what it was built from.
  await expect(sheet.getByTestId("card-body")).toBeVisible();
});

test("retain: an answer written before the flip is read back as a suggestion (W4.3)", async ({
  page,
}) => {
  await openRun(page, { [FIRST_NODE]: "mastered", [SECOND_NODE]: "mastered" });
  await openPhase(page, FIRST_NODE, "retain");

  const sheet = page.getByTestId("phase-retain");
  await sheet.getByTestId("field-card-answer").fill("the rule");
  await sheet.getByTestId("action-sure-1").click();
  // The judge's read sits over the grades; the grade stays the learner's.
  const suggestion = sheet.getByTestId("card-suggestion");
  await expect(suggestion).toContainText("the rule");
  await expect(suggestion).toContainText(/came back/i);
  // The filled blank is typeset and spaced from both halves, not raw `\(…\)`.
  const body = sheet.getByTestId("card-body");
  await expect(body.locator("math")).toHaveCount(1);
  await expect(body).not.toContainText("\\(");
  await expect(body).toContainText(/states .*the rule that the rest/);
  await sheet.getByTestId("action-grade-good").click();
});

test("retain: the quick aside explains the card on screen, not a generic prompt", async ({
  page,
}) => {
  await openRun(page, { [FIRST_NODE]: "mastered", [SECOND_NODE]: "mastered" });
  await openPhase(page, FIRST_NODE, "retain");

  const sheet = page.getByTestId("phase-retain");
  await sheet.getByTestId("action-sure-1").click();
  await sheet.getByText(/quick aside/i).click();
  const aside = sheet.getByTestId("card-explain");
  await expect(aside).toContainText(/turns on one rule/i);
  await expect(aside.locator("li")).toHaveCount(2);
});
