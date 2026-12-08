/**
 * Saved allocation runs. The budget control and chat both end in `recordRun`,
 * after the same backend allocation operation.
 */
import { randomUUID } from "node:crypto";
import { conflict, notFound } from "@/lib/api-error";
import { planningBackend } from "@/lib/backend";
import type {
  AllocationArtifact,
  DiscoveryArtifact,
} from "@/lib/backend/artifacts";
import type { RunSource } from "@/lib/contract/types";
import { db } from "@/lib/db";
import { allocationRun, evidence, reports } from "@/lib/planning/present";
import { ownedScenario, sessionRef } from "@/lib/planning/scenarios";

const STALE = "A newer run exists. Review it before making another edit.";

/**
 * Indexes a saved allocation as the scenario's newest run. `expectedBase`
 * must still be the current run, or the edit is stale and gets 409. Chat
 * passes "latest", because Atlas saves on top of whatever is current.
 */
export async function recordRun(input: {
  scenarioId: string;
  artifactUri: string;
  budgetCents: number;
  expectedBase: string | null | "latest";
  source: RunSource;
}) {
  return db.$transaction(async (tx) => {
    const scenario = await tx.scenario.findUniqueOrThrow({
      where: { id: input.scenarioId },
    });
    const base =
      input.expectedBase === "latest"
        ? scenario.currentRunId
        : input.expectedBase;
    const id = randomUUID();
    // Moving the scenario first locks its row, so concurrent edits run one at a
    // time. Postgres re-checks the condition after a concurrent commit, so of
    // two edits from the same base only one succeeds.
    const moved = await tx.scenario.updateMany({
      where: { id: input.scenarioId, currentRunId: base },
      data: { currentRunId: id, budgetCents: input.budgetCents },
    });
    if (moved.count === 0) throw conflict(STALE);
    const runs = await tx.run.count({
      where: { scenarioId: input.scenarioId },
    });
    return tx.run.create({
      data: {
        id,
        scenarioId: input.scenarioId,
        sequence: runs + 1,
        artifactUri: input.artifactUri,
        baseRunId: base,
        budgetCents: input.budgetCents,
        source: input.source,
      },
    });
  });
}

/** The budget control's edit: allocate, then index the run against its base. */
export async function createRun(
  userId: string,
  scenarioId: string,
  budgetCents: number,
  baseRunId: string | null,
) {
  const scenario = await ownedScenario(userId, scenarioId);
  if (scenario.currentRunId !== baseRunId) throw conflict(STALE);
  const backend = planningBackend();
  const uri = await backend.allocate(
    sessionRef(scenario),
    scenario.discoveryUri,
    budgetCents,
  );
  const run = await recordRun({
    scenarioId,
    artifactUri: uri,
    budgetCents,
    expectedBase: baseRunId,
    source: "control",
  });
  return getRun(userId, run.id);
}

async function ownedRun(userId: string, runId: string) {
  const run = await db.run.findFirst({
    where: { id: runId, scenario: { userId } },
    include: { scenario: true },
  });
  if (!run) throw notFound("The run");
  return run;
}

async function loadRun(userId: string, runId: string) {
  const run = await ownedRun(userId, runId);
  const backend = planningBackend();
  const ref = sessionRef(run.scenario);
  const artifact = await backend.readJson<AllocationArtifact>(
    ref,
    run.artifactUri,
  );
  const discovery = await backend.readJson<DiscoveryArtifact>(
    ref,
    run.scenario.discoveryUri,
  );
  return { run, artifact, discovery };
}

export async function getRun(userId: string, runId: string) {
  const { run, artifact, discovery } = await loadRun(userId, runId);
  return allocationRun(run, artifact, discovery.model_id ?? null);
}

export async function getEvidence(userId: string, runId: string) {
  const { run, artifact, discovery } = await loadRun(userId, runId);
  return evidence(
    allocationRun(run, artifact, discovery.model_id ?? null),
    discovery,
  );
}

export async function getReports(userId: string, runId: string) {
  const presented = await getRun(userId, runId);
  const latest = await db.proposal.findFirst({
    where: { runId },
    orderBy: { version: "desc" },
  });
  return reports(presented, latest?.id ?? null);
}

export { ownedRun };
