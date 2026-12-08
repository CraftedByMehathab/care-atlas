import { expect, test } from "@playwright/test";

test("home page loads with the brand font", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("CareAtlas");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CareAtlas");
  const fontFamily = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  expect(fontFamily).toContain("Instrument Sans");
});
