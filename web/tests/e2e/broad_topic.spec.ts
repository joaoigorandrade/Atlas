// A topic whose essentials need more than one map comes back as offers, and
// "Só ir" builds it whole as its essential four, asked for as `essentials`.

import { expect, test } from "@playwright/test";
import { clearRuns } from "./helpers";

test("a broad topic offers its parts, and 'Just go' builds it whole", async ({
  page,
  request,
}) => {
  await clearRuns(request);
  await page.goto("/");
  await page.getByTestId("screen-welcome").waitFor();
  await page.getByTestId("field-topic").fill("everything");
  await page.getByTestId("action-build").click();

  // The fixture's too-broad answer: three offers, and the way straight in.
  await expect(page.getByText("Atoms →")).toBeVisible({ timeout: 20_000 });
  const justGo = page.getByTestId("action-just-go");
  await expect(justGo).toBeVisible();

  const built = page.waitForRequest(
    (r) => r.url().includes("/api/generate") && r.postDataJSON()?.kind === "curriculum",
  );
  await justGo.click();
  const body = (await built).postDataJSON();
  expect(body.essentials).toBe(true);
  expect(body.scoped).toBeUndefined();
  expect(body.topic).toBe("everything");
});
