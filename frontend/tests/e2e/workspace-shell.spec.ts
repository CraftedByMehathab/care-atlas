/**
 * The workspace shell on the fixture backend: scenarios per planner
 * (criterion 11), steps and URL state, the Atlas panel, layout at every
 * width (criterion 3) and keyboard and axe (criterion 5).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectKeyboardReachesEverything } from "./keyboard";
import { signInAs } from "./session";
import { createScenario, desktopOnly } from "./workspace";

test("a planner creates a scenario and lands on the $2,000,000 proposal", async ({
  page,
  context,
}, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Create scenario" }).click();
  await expect(page).toHaveURL(/step=proposal/);
  await expect(
    page.getByRole("heading", { name: "Proposal", level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId("total-budget")).toHaveText("$2,000,000");

  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /Scenario from/ })).toHaveCount(
    1,
  );
});

test("planners see only their own scenarios; another planner's IDs return 404", async ({
  browser,
}, info) => {
  test.skip(desktopOnly(info.project.name));
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signInAs(owner, "Owner");
  const { scenarioId, firstRunId } = await createScenario(ownerPage);

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signInAs(other, "Other");
  await otherPage.goto("/dashboard");
  await expect(otherPage.getByText("No scenarios yet")).toBeVisible();
  for (const path of [
    `/scenarios/${scenarioId}`,
    `/runs/${firstRunId}`,
    `/runs/${firstRunId}/reports`,
  ]) {
    expect((await otherPage.request.get(`/api/v1${path}`)).status()).toBe(404);
  }
  // The page streams, so the status is already sent when the not-found UI renders.
  await otherPage.goto(`/dashboard/${scenarioId}`);
  await expect(
    otherPage.getByText("This page could not be found."),
  ).toBeVisible();
  await expect(
    otherPage.getByRole("navigation", { name: "Planning steps" }),
  ).toHaveCount(0);
});

test("steps switch, and the step and tract survive a reload", async ({
  page,
  context,
}, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}`);
  await expect(
    page.getByRole("heading", { name: "Discover", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: /28083950100/ }).click();
  await expect(
    page.getByRole("heading", { name: /Tract 9501, Leflore County/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: /Evaluate/ }).click();
  await expect(
    page.getByRole("heading", { name: "Evaluate", level: 1 }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Evaluate", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByText("Sent with run 1 and tract 28083950100"),
  ).toBeVisible();

  await page.getByRole("link", { name: /Discover/ }).click();
  await expect(
    page.getByRole("heading", { name: /Tract 9501, Leflore County/ }),
  ).toBeVisible();
});

test("the Atlas panel collapses and expands", async ({
  page,
  context,
}, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}`);
  const toggle = page.getByRole("button", { name: "Hide Atlas" });
  await toggle.click();
  await expect(page.getByLabel("Message Atlas")).toBeHidden();
  await page.getByRole("button", { name: "Show Atlas" }).click();
  await expect(page.getByLabel("Message Atlas")).toBeVisible();
});

test("every step fits the viewport with no horizontal scroll", async ({
  page,
  context,
}) => {
  await signInAs(context, "Test Planner");
  const { scenarioId } = await createScenario(page);
  for (const step of ["discover", "proposal", "adjust", "evaluate"]) {
    await page.goto(`/dashboard/${scenarioId}?step=${step}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${step} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});

test("keyboard reaches every control on the Adjust step with visible focus", async ({
  page,
  context,
}, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  // Number the controls only after the run has loaded and the page is stable.
  await expect(page.getByTestId("total-budget")).toHaveText("$2,000,000");
  await page.waitForLoadState("networkidle");
  await expectKeyboardReachesEverything(page);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`workspace steps have no accessibility violations in ${colorScheme} mode`, async ({
    page,
    context,
  }, info) => {
    test.skip(desktopOnly(info.project.name));
    await page.emulateMedia({ colorScheme });
    await signInAs(context, "Test Planner");
    const { scenarioId } = await createScenario(page);
    for (const step of ["discover", "proposal", "adjust", "evaluate"]) {
      await page.goto(
        `/dashboard/${scenarioId}?step=${step}&tract=28083950100`,
      );
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations, step).toEqual([]);
    }
    await page.goto("/dashboard");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
