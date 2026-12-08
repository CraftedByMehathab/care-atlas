/**
 * In-memory fixture store for scenarios, runs, proposals and approvals.
 *
 * The real backend keeps these in Firestore. This store lives for the life of
 * the Next.js server process, so a restart drops every saved run; the client
 * recovers by opening a new scenario. IDs are sequential so a replay of the
 * demo produces the same IDs.
 */
import { allocate, evidence } from "./engine";
import { buildProposal } from "./proposal";
import { buildEvaluation } from "./evaluation";
import type { AllocationRun, Approval, Evaluation, Proposal, RunConstraints, Scenario } from "@/lib/types";

interface Db {
  scenarios: Map<string, Scenario>;
  runs: Map<string, AllocationRun>;
  proposals: Map<string, Proposal>;
  approvals: Map<string, Approval>;
  evaluations: Map<string, Evaluation>;
  idempotency: Map<string, unknown>;
  /** Scenarios with an approved proposal. Their runs are frozen; edits need a new scenario. */
  frozen: Set<string>;
  seq: { scenario: number; run: number; proposal: number; approval: number };
  /** Fixture control: when true the next allocation fails once with 503. */
  failNextRun: boolean;
}

const g = globalThis as unknown as { __careatlas?: Db };
const db: Db = (g.__careatlas ??= {
  scenarios: new Map(),
  runs: new Map(),
  proposals: new Map(),
  approvals: new Map(),
  evaluations: new Map(),
  idempotency: new Map(),
  frozen: new Set(),
  seq: { scenario: 0, run: 0, proposal: 0, approval: 0 },
  failNextRun: false,
});

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryable = false,
  ) {
    super(message);
  }
}

const pad = (n: number) => String(n).padStart(3, "0");

export function setFailNextRun(v: boolean) {
  db.failNextRun = v;
}

/** Returns the stored result for a repeated key, so a retried POST does not act twice. */
export function idempotent<T>(key: string | null, scope: string, make: () => T): T {
  if (!key) return make();
  const k = `${scope}:${key}`;
  if (db.idempotency.has(k)) return db.idempotency.get(k) as T;
  const v = make();
  db.idempotency.set(k, v);
  return v;
}

export function createScenario(input: {
  state_code: string;
  county_fips: string[];
  budget_cents: number;
  source_evaluation_id?: string | null;
}): Scenario {
  if (!Number.isInteger(input.budget_cents) || input.budget_cents < 0) {
    throw new HttpError(422, "invalid_budget", "budget_cents must be a non-negative integer.");
  }
  db.seq.scenario += 1;
  const id = `scn_${pad(db.seq.scenario)}`;
  const s: Scenario = {
    scenario_id: id,
    session_id: `ses_${pad(db.seq.scenario)}`,
    current_run_id: null,
    state_code: input.state_code,
    county_fips: input.county_fips,
    budget_cents: input.budget_cents,
    source_evaluation_id: input.source_evaluation_id ?? null,
  };
  db.scenarios.set(id, s);
  return s;
}

export function getScenario(id: string): Scenario {
  const s = db.scenarios.get(id);
  if (!s) throw new HttpError(404, "scenario_not_found", `Scenario ${id} does not exist in this fixture server.`);
  return s;
}

export function scenarioForSession(sessionId: string): Scenario {
  for (const s of db.scenarios.values()) if (s.session_id === sessionId) return s;
  throw new HttpError(404, "session_not_found", `Session ${sessionId} does not exist in this fixture server.`);
}

export function createRun(
  scenarioId: string,
  input: { budget_cents: number; base_run_id: string | null; constraints?: Partial<RunConstraints> },
): AllocationRun {
  const s = getScenario(scenarioId);
  if (!Number.isInteger(input.budget_cents) || input.budget_cents < 0) {
    throw new HttpError(422, "invalid_budget", "budget_cents must be a non-negative integer. A zero budget is valid.");
  }
  const cap = input.constraints?.max_tablet_tracts ?? null;
  const overrides = input.constraints?.overrides ?? [];
  const ranking = input.constraints?.ranking ?? "need";
  if (ranking !== "need" && ranking !== "impact") throw new HttpError(422, "invalid_constraint", "ranking must be need or impact.");
  const candidateIds = new Set(evidence().filter((e) => e.recommendation !== "none").map((e) => e.census_tract_geoid));
  for (const o of overrides) {
    if (!candidateIds.has(o.geoid)) throw new HttpError(422, "invalid_override", `Tract ${o.geoid} has no matched intervention, so it cannot be added to or removed from the plan.`);
    if (o.action !== "include" && o.action !== "exclude") throw new HttpError(422, "invalid_override", "An override action must be include or exclude.");
    if (typeof o.reason !== "string" || o.reason.trim().length < 3) throw new HttpError(422, "invalid_override", "Each adjustment needs a reason. It is shown in the proposal.");
  }
  if (cap !== null && (!Number.isInteger(cap) || cap < 0)) {
    throw new HttpError(422, "invalid_constraint", "max_tablet_tracts must be null or a non-negative integer.");
  }
  if (db.frozen.has(scenarioId)) {
    throw new HttpError(409, "scenario_frozen", "This scenario has an approved proposal, so its run is frozen. Start a revised scenario from Evaluate to change the budget.");
  }
  if ((input.base_run_id ?? null) !== s.current_run_id) {
    throw new HttpError(409, "stale_base_run", `This edit was based on ${input.base_run_id ?? "no run"}, but the scenario is now at ${s.current_run_id}.`);
  }
  if (db.failNextRun) {
    db.failNextRun = false;
    throw new HttpError(503, "upstream_unavailable", "The allocation service did not respond (simulated failure). The last saved run is unchanged.", true);
  }
  db.seq.run += 1;
  const run = allocate({
    scenario_id: scenarioId,
    run_id: `run_${pad(db.seq.run)}`,
    base_run_id: input.base_run_id,
    budget_cents: input.budget_cents,
    constraints: { max_tablet_tracts: cap, overrides: overrides.map((o) => ({ geoid: o.geoid, action: o.action, reason: o.reason.trim() })), ranking },
  });
  db.runs.set(run.run_id, run);
  s.current_run_id = run.run_id;
  s.budget_cents = run.budget_cents;
  return run;
}

export function getRun(id: string): AllocationRun {
  const r = db.runs.get(id);
  if (!r) throw new HttpError(404, "run_not_found", `Run ${id} does not exist in this fixture server.`);
  return r;
}

export function createProposal(runId: string): Proposal {
  const run = getRun(runId);
  const versions = [...db.proposals.values()].filter((p) => p.run_id === runId).length;
  db.seq.proposal += 1;
  const p = buildProposal(`prop_${pad(db.seq.proposal)}`, versions + 1, run, evidence());
  db.proposals.set(p.proposal_id, p);
  return p;
}

export function getProposal(id: string): Proposal {
  const p = db.proposals.get(id);
  if (!p) throw new HttpError(404, "proposal_not_found", `Proposal ${id} does not exist in this fixture server.`);
  return p;
}

export function approve(proposalId: string, input: { run_id: string; version: number }): Approval {
  const p = getProposal(proposalId);
  if (p.run_id !== input.run_id || p.version !== input.version) {
    throw new HttpError(409, "stale_proposal", "The proposal version or run does not match the one being approved.");
  }
  if (p.approval_event_id) return db.approvals.get(p.approval_event_id)!;
  db.seq.approval += 1;
  const a: Approval = {
    approval_event_id: `apr_${pad(db.seq.approval)}`,
    proposal_id: p.proposal_id,
    version: p.version,
    run_id: p.run_id,
  };
  p.approval_event_id = a.approval_event_id;
  db.approvals.set(a.approval_event_id, a);
  db.frozen.add(getRun(a.run_id).scenario_id);
  db.evaluations.set(a.approval_event_id, buildEvaluation(a, getRun(a.run_id), evidence()));
  return a;
}

export function getEvaluation(approvalId: string): Evaluation {
  const e = db.evaluations.get(approvalId);
  if (!e) throw new HttpError(404, "approval_not_found", `Approval ${approvalId} does not exist in this fixture server.`);
  return e;
}
