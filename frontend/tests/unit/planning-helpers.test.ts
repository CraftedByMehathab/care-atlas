/**
 * Pure helpers behind the workspace: money parsing and formatting, the SSE
 * frame parser, the fixture Atlas's budget reading and the report and
 * evidence builders.
 */
import { describe, expect, test } from "vitest";
import discovery from "@/fixtures/atlas/discovery.json";
import python0 from "@/fixtures/atlas/parity/allocation-0.json";
import python140 from "@/fixtures/atlas/parity/allocation-140000000.json";
import type {
  AllocationArtifact,
  DiscoveryArtifact,
} from "@/lib/backend/artifacts";
import { budgetInMessage } from "@/lib/backend/fixture/atlas-script";
import { auditFundedCohort } from "@/lib/backend/fixture/audit";
import { parseFrame } from "@/lib/client/sse";
import {
  dollarsToCents,
  formatPp,
  formatUsd,
  formatUsdShort,
} from "@/lib/money";
import {
  allocationRun,
  evidence,
  REACH_UNAVAILABLE,
  reports,
} from "@/lib/planning/present";

const record = {
  id: "run-2",
  scenarioId: "scenario-1",
  sequence: 2,
  baseRunId: "run-1",
  budgetCents: BigInt(140_000_000),
  source: "control",
  createdAt: new Date("2026-12-08T12:00:00Z"),
};

function run(result: object, funded: string[]) {
  const artifact = {
    ...result,
    schema_version: 1,
    data_mode: "fixture",
    equity_audit: auditFundedCohort(funded),
    discovery_uri: "careatlas://artifact/" + "0".repeat(64),
    snapshot_id: (discovery as DiscoveryArtifact).snapshot_id,
  } as AllocationArtifact;
  return allocationRun(record, artifact, "fixture-ols-ms65-v1");
}

const fundedIn = (result: typeof python140) =>
  result.rows.filter((r) => r.status === "funded").map((r) => r.geoid);

describe("money", () => {
  test.each([
    ["1400000", 140_000_000],
    ["$1,400,000", 140_000_000],
    ["0", 0],
    ["12.5", 1250],
    ["100000000", 10_000_000_000],
  ])("parses %s to %i cents", (input, cents) =>
    expect(dollarsToCents(input)).toBe(cents),
  );

  test.each(["-5", "1.234", "1,40,000", "abc", "100000000.01", ""])(
    "rejects %s",
    (input) => expect(dollarsToCents(input)).toBeNull(),
  );

  test("formats tables, summaries and percentage points as BRAND.md asks", () => {
    expect(formatUsd(140_000_000)).toBe("$1,400,000");
    expect(formatUsdShort(200_000_000)).toBe("$2.0M");
    expect(formatPp(4.2)).toBe("+4.2 pp");
    expect(formatPp(-20)).toBe("−20.0 pp");
  });
});

test("an SSE frame parses to its id, event and JSON data", () => {
  expect(parseFrame('id: 3\nevent: run_saved\ndata: {"run_id":"r"}')).toEqual({
    id: 3,
    event: "run_saved",
    data: { run_id: "r" },
  });
});

describe("the fixture Atlas reads budgets in plain language", () => {
  test.each([
    ["Change the budget to $1.4 million", 140_000_000],
    ["try 1.4M", 140_000_000],
    ["Use $1,400,000 instead", 140_000_000],
    ["Make the budget 2000000", 200_000_000],
    ["Set it to $0", 0],
  ])("%s", (text, cents) => expect(budgetInMessage(text)).toBe(cents));

  test("a question without an amount is not a budget edit", () => {
    expect(budgetInMessage("Why is tract 9501 a priority?")).toBeNull();
    expect(budgetInMessage("Explain 28083950100 and 2000000")).toBeNull();
  });
});

describe("reports from a saved run", () => {
  test("spending sums funded rows and reach is unavailable with its reason", () => {
    const report = reports(run(python140, fundedIn(python140)), null);
    expect(report.spending_by_intervention).toEqual({
      wireline_subsidy: 140_000_000,
      tablet_kit: 0,
    });
    expect(report.proposed_cents + report.remaining_cents).toBe(140_000_000);
    expect(report.estimated_household_reach).toBeNull();
    expect(report.reach_unavailable_reason).toBe(REACH_UNAVAILABLE);
    expect(report.equity_audit.run_id).toBe("run-2");
  });

  test("an empty funded cohort makes the audit unavailable", () => {
    const audit = reports(run(python0, []), null).equity_audit;
    expect(audit).toMatchObject({
      status: "unavailable",
      reason: "No funded tracts",
      groups: [],
    });
  });

  test("the audit compares funded tracts with all 65, with denominators", () => {
    const group = reports(run(python140, fundedIn(python140)), null)
      .equity_audit.groups[0];
    expect(group.baseline_denominator).toBe(65);
    expect(group.selected_denominator).toBe(3);
    expect(group.delta_pp).toBeCloseTo(
      100 * (group.selected_share! - group.baseline_share!),
      1,
    );
  });
});

test("evidence ranks tracts by predicted gap and explains conditional kits", () => {
  const response = evidence(
    run(python140, fundedIn(python140)),
    discovery as DiscoveryArtifact,
  );
  expect(response.rows).toHaveLength(65);
  const gaps = response.rows.map((r) => r.predicted_gap_pp ?? -Infinity);
  expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
  const tract = response.rows.find(
    (r) => r.census_tract_geoid === "28083950100",
  )!;
  expect(tract.verification_status).toBe("coverage_unverified");
  expect(tract.drivers.length).toBeLessThanOrEqual(3);
  expect(tract.evidence_refs.map((r) => r.label)).toContain(
    "CDC PLACES tract health estimates",
  );
});
