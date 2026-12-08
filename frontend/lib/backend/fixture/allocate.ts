/**
 * Fixture-only TypeScript port of agent/care_atlas/planning.py `allocate()`.
 * It lets the budget control work at any amount without the agent. Live mode
 * never uses it. tests/unit/fixture-allocate.test.ts keeps it identical to the
 * Python results in fixtures/atlas/parity.
 */
import type {
  AllocationArtifactRow,
  DiscoveryTract,
} from "@/lib/backend/artifacts";
import type { Intervention, RowStatus } from "@/lib/contract/types";

export const RULE_VERSION = "track2-v1";
export const COST_VERSION = "demo-unit-costs-v1";
const WIRELINE_CENTS = 250_000;
const TABLET_CENTS = 50_000;

type Tract = DiscoveryTract & { geoid: string };

function candidate(
  row: Tract,
  intervention: Intervention,
  units: number,
  status: RowStatus,
  reason: string,
): AllocationArtifactRow {
  const wireline = intervention === "wireline_subsidy";
  return {
    geoid: row.geoid,
    county_name: row.county_name,
    intervention,
    candidate_units: units,
    funded_units: 0,
    status,
    reason_codes: [reason],
    cost_cents: 0,
    unit_cost_cents: wireline ? WIRELINE_CENTS : TABLET_CENTS,
    unit: wireline ? "broadband_serviceable_location" : "tablet_kit",
    potential_households: null,
  };
}

// Mirrors Python's evaluation order exactly, so floating-point priorities match.
function priority(row: Tract, unserved: number, total: number) {
  let gap = row.predicted_gap_pp;
  if (gap === null || !Number.isFinite(gap)) gap = row.observed_gap_pp || 0;
  return (0.7 * Math.max(0, Math.min(gap, 25))) / 25 + (0.3 * unserved) / total;
}

function tabletCandidate(row: Tract) {
  const cellular = row.hh_cellular_data_only_count;
  const noDevice = row.hh_no_computing_device_count;
  const offline = row.hh_no_internet_access_count;
  const households = row.total_households;
  if (households && offline !== null && offline >= households) {
    return candidate(
      row,
      "tablet_kit",
      0,
      "ineligible",
      "offline_tract_requires_connectivity",
    );
  }
  if (cellular && noDevice && cellular > 0 && noDevice > 0) {
    return candidate(
      row,
      "tablet_kit",
      Math.min(cellular, noDevice),
      "conditional",
      "coverage_and_household_eligibility_unverified",
    );
  }
  return candidate(
    row,
    "tablet_kit",
    0,
    "ineligible",
    "missing_connectivity_or_device_signal",
  );
}

/** Funds wireline units against a hard cap; tablet kits stay conditional. */
export function allocate(rows: Tract[], budgetCents: number) {
  let remaining = budgetCents;
  const result: AllocationArtifactRow[] = [];
  const ranked: [Tract, number][] = [];
  const byGeoid = [...rows].sort((a, b) => (a.geoid < b.geoid ? -1 : 1));

  for (const row of byGeoid) {
    const unserved = row.unserved_bsl_under_25_3_count;
    const total = row.total_bsl_locations;
    if (unserved === null || unserved <= 0) {
      result.push(
        candidate(
          row,
          "wireline_subsidy",
          0,
          "ineligible",
          "no_modeled_unserved_bsl",
        ),
      );
    } else if (!total || unserved > total) {
      result.push(
        candidate(
          row,
          "wireline_subsidy",
          0,
          "ineligible",
          "invalid_modeled_bsl_counts",
        ),
      );
    } else {
      ranked.push([row, priority(row, unserved, total)]);
    }
    result.push(tabletCandidate(row));
  }

  ranked.sort((a, b) => b[1] - a[1] || (a[0].geoid < b[0].geoid ? -1 : 1));
  for (const [row, score] of ranked) {
    const eligible = row.unserved_bsl_under_25_3_count as number;
    const funded = Math.min(eligible, Math.floor(remaining / WIRELINE_CENTS));
    const reason = funded
      ? "modeled_unserved_bsl_priority"
      : "budget_below_unit_cost_or_exhausted";
    const item = candidate(
      row,
      "wireline_subsidy",
      eligible,
      funded ? "funded" : "deferred",
      reason,
    );
    item.funded_units = funded;
    item.cost_cents = funded * WIRELINE_CENTS;
    item.priority_score = Number(score.toFixed(6));
    if (funded > 0 && funded < eligible)
      item.reason_codes.push("partial_budget_funding");
    result.push(item);
    remaining -= item.cost_cents;
  }

  return {
    rule_version: RULE_VERSION,
    cost_assumption_version: COST_VERSION,
    budget_cents: budgetCents,
    proposed_cents: budgetCents - remaining,
    remaining_cents: remaining,
    rows: result,
    constraint_status: "within_budget",
  };
}
