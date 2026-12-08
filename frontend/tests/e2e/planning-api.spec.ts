/**
 * The /api/v1 planning routes against the contract's retry and error rules:
 * idempotent POSTs, stale edits, input validation, ownership, sign-in and
 * stream resume with Last-Event-ID.
 */
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInAs } from "./session";
import { createScenario, desktopOnly, getScenario, post } from "./workspace";

test.beforeEach(async ({ context }, info) => {
  test.skip(desktopOnly(info.project.name));
  await signInAs(context, "API Planner");
});

test("a repeated key returns the first run; the same key with other input returns 409", async ({
  page,
}) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  const key = randomUUID();
  const body = { budget_cents: 140_000_000, base_run_id: firstRunId };
  const first = await (
    await post(page.request, `/scenarios/${scenarioId}/runs`, body, key)
  ).json();
  const again = await (
    await post(page.request, `/scenarios/${scenarioId}/runs`, body, key)
  ).json();
  expect(again.run_id).toBe(first.run_id);
  const reused = await post(
    page.request,
    `/scenarios/${scenarioId}/runs`,
    { ...body, budget_cents: 1 },
    key,
  );
  expect(reused.status()).toBe(409);
  expect((await getScenario(page, scenarioId)).runs).toHaveLength(2);
});

test("an edit against a stale base returns 409 with the contract body", async ({
  page,
}) => {
  const { scenarioId } = await createScenario(page);
  const stale = await post(page.request, `/scenarios/${scenarioId}/runs`, {
    budget_cents: 1,
    base_run_id: null,
  });
  expect(stale.status()).toBe(409);
  const body = await stale.json();
  expect(body.error).toMatchObject({ code: "conflict", retryable: false });
  expect(body.error.request_id).toBeTruthy();
});

test("invalid input returns 422, and a zero budget is valid", async ({
  page,
}) => {
  const { scenarioId, firstRunId } = await createScenario(page);
  for (const budget of [-1, 1.5, "100"]) {
    const response = await post(page.request, `/scenarios/${scenarioId}/runs`, {
      budget_cents: budget,
      base_run_id: firstRunId,
    });
    expect(response.status(), String(budget)).toBe(422);
  }
  const missingKey = await page.request.post(
    `/api/v1/scenarios/${scenarioId}/runs`,
    {
      data: { budget_cents: 0, base_run_id: firstRunId },
    },
  );
  expect(missingKey.status()).toBe(422);
  const zero = await post(page.request, `/scenarios/${scenarioId}/runs`, {
    budget_cents: 0,
    base_run_id: firstRunId,
  });
  expect(zero.status()).toBe(201);
});

test("signed-out requests to the planning routes return 401", async ({
  playwright,
}) => {
  const anonymous = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  for (const path of ["/scenarios", "/map", "/runs/x", "/proposals/x"]) {
    expect((await anonymous.get(`/api/v1${path}`)).status(), path).toBe(401);
  }
});

test("a chat stream resumes after Last-Event-ID without a second run", async ({
  page,
}) => {
  const { scenarioId, sessionId, firstRunId } = await createScenario(page);
  const key = randomUUID();
  const body = {
    text: "Change the budget to $1.4 million",
    scenario_id: scenarioId,
    base_run_id: firstRunId,
    selected_geoid: null,
  };
  const ids = (text: string) =>
    [...text.matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]));
  const first = await (
    await post(page.request, `/sessions/${sessionId}/messages`, body, key)
  ).text();
  expect(first).toContain("event: run_saved");
  expect(first).toMatch(/event: completed/);

  const resumed = await page.request.post(
    `/api/v1/sessions/${sessionId}/messages`,
    {
      data: body,
      headers: { "Idempotency-Key": key, "Last-Event-ID": "2" },
    },
  );
  const replay = ids(await resumed.text());
  expect(replay[0]).toBe(3);
  expect(replay.at(-1)).toBe(ids(first).at(-1));
  expect((await getScenario(page, scenarioId)).runs).toHaveLength(2);
});
