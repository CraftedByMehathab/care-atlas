/** Scenarios: one Atlas session and one Discovery artifact per planner workspace. */
import { invalidInput, notFound } from "@/lib/api-error";
import { planningBackend } from "@/lib/backend";
import type { SessionRef } from "@/lib/backend/types";
import type { Scenario } from "@/lib/contract/types";
import { db } from "@/lib/db";
import { runSummary } from "@/lib/planning/present";
import { budgetCents } from "@/lib/planning/request";

type ScenarioRecord = NonNullable<Awaited<ReturnType<typeof findOwned>>>;

const findOwned = (userId: string, scenarioId: string) =>
  db.scenario.findFirst({
    where: { id: scenarioId, userId },
    include: { runs: { orderBy: { sequence: "asc" } } },
  });

/** The caller's scenario, or 404 for an unknown ID or someone else's. */
export async function ownedScenario(userId: string, scenarioId: string) {
  const scenario = await findOwned(userId, scenarioId);
  if (!scenario) throw notFound("The scenario");
  return scenario;
}

export const sessionRef = (scenario: {
  userId: string;
  agentSessionId: string;
}): SessionRef => ({
  userId: scenario.userId,
  sessionId: scenario.agentSessionId,
});

export function presentScenario(scenario: ScenarioRecord): Scenario {
  return {
    scenario_id: scenario.id,
    session_id: scenario.agentSessionId,
    state_code: "MS",
    county_fips: [],
    budget_cents: Number(scenario.budgetCents),
    current_run_id: scenario.currentRunId,
    created_at: scenario.createdAt.toISOString(),
    runs: scenario.runs.map(runSummary),
  };
}

export async function listScenarios(userId: string) {
  const scenarios = await db.scenario.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { runs: { orderBy: { sequence: "asc" } } },
  });
  return scenarios.map(presentScenario);
}

/** Opens an Atlas session and runs Discovery once; every run allocates against it. */
export async function createScenario(
  userId: string,
  input: Record<string, unknown>,
) {
  if (input.state_code !== "MS") throw invalidInput("state_code must be MS.");
  if (!Array.isArray(input.county_fips) || input.county_fips.length) {
    throw invalidInput(
      "county_fips must be empty: the workspace covers the Mississippi sample.",
    );
  }
  const cents = budgetCents(input.budget_cents);
  const backend = planningBackend();
  const ref = await backend.createSession(userId);
  const discoveryUri = await backend.discover(ref);
  const created = await db.scenario.create({
    data: {
      userId,
      agentSessionId: ref.sessionId,
      discoveryUri,
      budgetCents: cents,
    },
  });
  return presentScenario({ ...created, runs: [] });
}
