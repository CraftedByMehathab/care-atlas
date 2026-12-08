/**
 * Discover (criteria 12 and 18): all 65 tracts on the map and in the table,
 * evidence that matches the Discovery artifact for the same GEOID and
 * snapshot, and Predicted and Modeled labels at the point of use.
 */
import { expect, test } from "@playwright/test";
import discovery from "@/fixtures/atlas/discovery.json";
import { signInAs } from "./session";
import { createScenario, desktopOnly } from "./workspace";

const GEOID = "28083950100";
const tract = discovery.rows.find((row) => row.geoid === GEOID)!;

test.beforeEach(async ({ page, context }, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=discover`);
});

test("all 65 covered tracts appear on the map and in the table", async ({
  page,
}) => {
  await expect(
    page.getByTestId("tract-map").locator("path[data-geoid]"),
  ).toHaveCount(65);
  await expect(page.getByRole("button", { name: /^Tract / })).toHaveCount(65);
});

test("a tract's evidence matches the Discovery artifact for the same snapshot", async ({
  page,
}) => {
  await page.getByRole("button", { name: new RegExp(GEOID) }).click();
  const panel = page.getByRole("article");
  await expect(
    panel.getByRole("heading", { name: "Tract 9501, Leflore County" }),
  ).toBeVisible();
  await expect(panel.getByText(`GEOID ${GEOID}`)).toBeVisible();
  await expect(panel).toContainText("−0.4 pp");
  await expect(panel).toContainText("+1.7 pp");
  for (const driver of tract.drivers) {
    await expect(panel).toContainText(driver.feature.replaceAll("_", " "));
  }
  await expect(page.getByTestId("snapshot-id")).toContainText(
    discovery.snapshot_id.slice(0, 12),
  );
  await expect(panel).toContainText("associations in the model, not causes");
});

test("predicted and modeled values carry their labels", async ({ page }) => {
  await page.getByRole("button", { name: new RegExp(GEOID) }).click();
  const panel = page.getByRole("article");
  await expect(panel.getByText("Predicted", { exact: true })).toBeVisible();
  await expect(panel.getByText("Modeled", { exact: true })).toHaveCount(2);
  await expect(
    page.getByRole("columnheader", { name: /Predicted gap/ }),
  ).toContainText("Predicted");
});

test("Atlas explains the selected tract with the same GEOID and labels", async ({
  page,
}) => {
  await page.getByRole("button", { name: new RegExp(GEOID) }).click();
  await page.getByLabel("Message Atlas").fill("Why is this tract a priority?");
  await page.getByRole("button", { name: "Send" }).click();
  const answer = page
    .getByRole("listitem")
    .filter({ hasText: `Tract ${GEOID} in Leflore County` });
  await expect(answer).toContainText(
    "(Predicted, from the fixture stand-in model)",
  );
  await expect(answer).toContainText("associations, not causes");
});
