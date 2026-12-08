/**
 * Proposal and Adjust (criteria 13 to 15): the $2,000,000 to $1,400,000
 * replay through the budget control and through chat, conditional tablet
 * kits, a dropped chat stream and a stale edit.
 */
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./session";
import {
  createScenario,
  decision,
  desktopOnly,
  getRun,
  getScenario,
  post,
} from "./workspace";

test.beforeEach(async ({ context }, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
});

async function editWithControl(page: Page, dollars: string) {
  const input = page.getByLabel("Budget in US dollars");
  await input.fill(dollars);
  await page.getByRole("button", { name: "Save as a new run" }).click();
}

async function editWithChat(page: Page, text: string) {
  await page.getByLabel("Message Atlas").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/I saved a new allocation/)).toBeVisible();
}

test("the $1.4M edit gives the same rows and totals through the control and through chat", async ({
  page,
}) => {
  const control = await createScenario(page);
  await page.goto(`/dashboard/${control.scenarioId}?step=adjust`);
  await editWithControl(page, "1,400,000");
  await expect(
    page.getByRole("combobox", { name: "Selected run" }),
  ).toHaveValue(/.+/);
  await expect(page.getByTestId("total-budget")).toHaveText("$1,400,000");

  const chat = await createScenario(page);
  await page.goto(`/dashboard/${chat.scenarioId}?step=adjust`);
  await editWithChat(page, "Change the budget to $1.4 million");
  await expect(page.getByTestId("total-budget")).toHaveText("$1,400,000");

  const [byControl, byChat] = await Promise.all(
    [control, chat].map(async ({ scenarioId }) => {
      const scenario = await getScenario(page, scenarioId);
      expect(scenario.runs.map((r) => r.budget_cents)).toEqual([
        200_000_000, 140_000_000,
      ]);
      return getRun(page, scenario.current_run_id!);
    }),
  );
  expect(byControl.source).toBe("control");
  expect(byChat.source).toBe("chat");
  expect(decision(byChat)).toEqual(decision(byControl));
  const funded = byControl.rows.reduce((sum, row) => sum + row.cost_cents, 0);
  expect(funded + byControl.remaining_cents).toBe(140_000_000);
});

test("earlier runs stay readable after an edit", async ({ page }) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  await editWithControl(page, "1400000");
  await expect(page.getByTestId("total-budget")).toHaveText("$1,400,000");
  await page.getByRole("link", { name: /Run 1 · \$2,000,000/ }).click();
  await expect(page.getByTestId("total-budget")).toHaveText("$2,000,000");
  expect((await getRun(page, firstRunId)).budget_cents).toBe(200_000_000);
});

test("conditional tablet kits show why they are conditional", async ({
  page,
}) => {
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=proposal`);
  await expect(page.getByTestId("conditional-summary")).toContainText(
    "cellular coverage and household eligibility are unverified",
  );
  await page.getByRole("combobox", { name: "Show" }).selectOption("candidates");
  const row = page
    .locator('[data-testid="allocation-row"][data-status="conditional"]')
    .first();
  await expect(row).toContainText("Conditional");
  await expect(row).toContainText("upper bound");
});

test("a dropped chat stream resumes without a second run", async ({ page }) => {
  const { scenarioId } = await createScenario(page);
  const resumedFrom: (string | undefined)[] = [];
  let dropped = false;
  await page.route("**/messages", async (route) => {
    resumedFrom.push(route.request().headers()["last-event-id"]);
    if (dropped) return route.continue();
    dropped = true;
    // Deliver the first two events, then end the body as a dropped connection would.
    const response = await route.fetch();
    const frames =
      (await response.text()).split("\n\n").slice(0, 2).join("\n\n") + "\n\n";
    await route.fulfill({ response, body: frames });
  });
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  await editWithChat(page, "Change the budget to $1.4 million");
  expect(resumedFrom).toEqual([undefined, "2"]);
  const scenario = await getScenario(page, scenarioId);
  expect(scenario.runs).toHaveLength(2);
});

test("a stale edit shows the newer run instead of saving", async ({ page }) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  await expect(
    page.getByRole("button", { name: "Save as a new run" }),
  ).toBeVisible();
  // Another tab saves a run the open page doesn't know about.
  await post(page.request, `/scenarios/${scenarioId}/runs`, {
    budget_cents: 100_000_000,
    base_run_id: firstRunId,
  });

  await editWithControl(page, "1400000");
  await expect(page.getByText("A newer run was saved")).toBeVisible();
  await expect(page.getByTestId("total-budget")).toHaveText("$1,000,000");
  const scenario = await getScenario(page, scenarioId);
  expect(scenario.runs.map((r) => r.budget_cents)).toEqual([
    200_000_000, 100_000_000,
  ]);
});

test("an invalid budget is explained inline and saves nothing", async ({
  page,
}) => {
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  await editWithControl(page, "-5");
  await expect(
    page.getByText("Enter an amount from $0 to $100,000,000"),
  ).toBeVisible();
  expect((await getScenario(page, scenarioId)).runs).toHaveLength(1);
});
