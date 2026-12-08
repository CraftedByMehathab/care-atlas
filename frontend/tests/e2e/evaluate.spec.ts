/**
 * Evaluate (criteria 14, 16, 17 and 18): reports that name their run, the
 * empty-cohort audit, upstream failures that keep the last run, and an
 * approval that freezes the memo.
 */
import { expect, test } from "@playwright/test";
import { testEnv } from "./test-env";
import { signInAs } from "./session";
import { createScenario, desktopOnly, getScenario, post } from "./workspace";

test.beforeEach(async ({ context }, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "Test Planner");
});

const fault = (value: string) => ({
  name: "careatlas-fixture-fault",
  value,
  url: testEnv.AUTH_URL,
});

test("every report names the selected run and projections are labeled", async ({
  page,
}) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  const second = await (
    await post(page.request, `/scenarios/${scenarioId}/runs`, {
      budget_cents: 140_000_000,
      base_run_id: firstRunId,
    })
  ).json();
  await page.goto(
    `/dashboard/${scenarioId}?step=evaluate&run=${second.run_id}`,
  );
  await expect(
    page.getByRole("heading", { name: /Spending by intervention, run 2/ }),
  ).toContainText("Estimated");
  await expect(
    page.getByRole("heading", { name: "Equity audit, run 2" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Board memo, run 2" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Estimated household reach: Unavailable/),
  ).toBeVisible();
  await expect(page.getByText("of 65 tracts").first()).toBeVisible();
});

test("an empty funded cohort shows the audit as unavailable with its reason", async ({
  page,
}) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  const zero = await (
    await post(page.request, `/scenarios/${scenarioId}/runs`, {
      budget_cents: 0,
      base_run_id: firstRunId,
    })
  ).json();
  await page.goto(`/dashboard/${scenarioId}?step=evaluate&run=${zero.run_id}`);
  await expect(page.getByTestId("audit-unavailable")).toHaveText(
    "Unavailable: No funded tracts.",
  );
});

test("an upstream failure keeps the last saved run and offers a retry", async ({
  page,
  context,
}) => {
  const { scenarioId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  await context.addCookies([fault("allocate")]);
  await page.getByLabel("Budget in US dollars").fill("1400000");
  await page.getByRole("button", { name: "Save as a new run" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Allocation is unavailable" }),
  ).toBeVisible();
  await expect(page.getByTestId("total-budget")).toHaveText("$2,000,000");

  await context.clearCookies({ name: "careatlas-fixture-fault" });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("total-budget")).toHaveText("$1,400,000");
  expect((await getScenario(page, scenarioId)).runs).toHaveLength(2);
});

test("a failed Atlas turn says so and keeps the last saved run", async ({
  page,
  context,
}) => {
  const { scenarioId } = await createScenario(page);
  await context.addCookies([fault("turn")]);
  await page.goto(`/dashboard/${scenarioId}?step=adjust`);
  await page
    .getByLabel("Message Atlas")
    .fill("Change the budget to $1.4 million");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText("Atlas could not finish this answer"),
  ).toBeVisible();
  expect((await getScenario(page, scenarioId)).runs).toHaveLength(1);
});

test("approval freezes the memo and its run; a later edit leaves it unchanged", async ({
  page,
}) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  await page.goto(`/dashboard/${scenarioId}?step=evaluate`);
  await page.getByRole("button", { name: "Draft memo" }).click();
  const memoText = page.getByText(/Draft board memo for run 1/);
  await expect(memoText).toBeVisible();
  const before = await memoText.textContent();
  const pdf = page.getByRole("link", { name: "Download PDF" });
  const download = await page.request.get((await pdf.getAttribute("href"))!);
  expect(download.headers()["content-type"]).toBe("application/pdf");

  await page.getByRole("button", { name: "Approve memo" }).click();
  await page.getByRole("button", { name: "Confirm approval" }).click();
  await expect(page.getByTestId("memo-approved")).toContainText(
    "Version 1 and run 1 are frozen",
  );

  await post(page.request, `/scenarios/${scenarioId}/runs`, {
    budget_cents: 140_000_000,
    base_run_id: firstRunId,
  });
  expect(
    (await post(page.request, `/runs/${firstRunId}/proposals`, {})).status(),
  ).toBe(409);
  await page.goto(`/dashboard/${scenarioId}?step=evaluate&run=${firstRunId}`);
  await expect(page.getByText(/Draft board memo for run 1/)).toHaveText(
    before!,
  );
  await expect(page.getByTestId("memo-approved")).toBeVisible();
});
