import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import type { AllocationRun, Scenario } from "@/lib/contract/types";

/** POSTs to /api/v1 as the signed-in browser, with a fresh Idempotency-Key unless given one. */
export async function post(
  request: APIRequestContext,
  path: string,
  data: unknown,
  key = randomUUID(),
) {
  return request.post(`/api/v1${path}`, {
    data,
    headers: { "Idempotency-Key": key },
  });
}

/** Creates a $2,000,000 scenario and its first run through the API, as the dashboard does. */
export async function createScenario(page: Page) {
  const created = await post(page.request, "/scenarios", {
    state_code: "MS",
    county_fips: [],
    budget_cents: 200_000_000,
  });
  expect(created.status()).toBe(201);
  const scenario: Scenario = await created.json();
  const first = await post(
    page.request,
    `/scenarios/${scenario.scenario_id}/runs`,
    {
      budget_cents: 200_000_000,
      base_run_id: null,
    },
  );
  expect(first.status()).toBe(201);
  const run: AllocationRun = await first.json();
  return {
    scenarioId: scenario.scenario_id,
    sessionId: scenario.session_id,
    firstRunId: run.run_id,
  };
}

export async function getScenario(
  page: Page,
  scenarioId: string,
): Promise<Scenario> {
  return (await page.request.get(`/api/v1/scenarios/${scenarioId}`)).json();
}

export async function getRun(
  page: Page,
  runId: string,
): Promise<AllocationRun> {
  return (await page.request.get(`/api/v1/runs/${runId}`)).json();
}

/** Rows and totals that two runs must share to count as the same allocation. */
export const decision = (run: AllocationRun) => ({
  budget: run.budget_cents,
  proposed: run.proposed_cents,
  remaining: run.remaining_cents,
  rows: run.rows.map((r) => [
    r.geoid,
    r.intervention,
    r.status,
    r.funded_units,
    r.cost_cents,
    r.reason_codes,
  ]),
});

/** Flow tests run once, at desktop width; layout is checked at every width separately. */
export const desktopOnly = (projectName: string) => projectName !== "desktop";
