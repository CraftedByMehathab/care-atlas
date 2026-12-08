/**
 * Pure mapping from Atlas's saved artifacts and the run index to contract
 * payloads. Every figure comes from the artifact; nothing is recomputed
 * except sums of its rows.
 */
import type {
  AllocationArtifact,
  DiscoveryArtifact,
} from "@/lib/backend/artifacts";
import type {
  AllocationRun,
  EvidenceRef,
  EvidenceResponse,
  EvidenceRow,
  ProjectedReports,
  RunSource,
  RunSummary,
} from "@/lib/contract/types";
import { reasonText } from "@/lib/planning/reasons";

export interface RunRecord {
  id: string;
  scenarioId: string;
  sequence: number;
  baseRunId: string | null;
  budgetCents: bigint;
  source: string;
  createdAt: Date;
}

export const REACH_UNAVAILABLE =
  "Not estimated: modeled serviceable locations are not household counts, and tablet kits are conditional.";

const SOURCE_LABELS: [string, string][] = [
  ["cdc_tract_health_utilization", "CDC PLACES tract health estimates"],
  [
    "acs_income_and_device_ownership",
    "US Census ACS 5-Year households and devices",
  ],
  [
    "fcc_broadband_coverage_by_tract",
    "Broadband coverage modeled from FCC BDC benchmarks",
  ],
  [
    "active_health_facilities_registry",
    "CMS NPPES facilities with HRSA shortage scores",
  ],
  [
    "historical_facility_closures_10yr",
    "Rural closures from the UNC Sheps Center and CMS NPPES",
  ],
  ["v_ms_track2_features", "CareAtlas tract feature view"],
  ["t_ms_track2_grant_plan", "CareAtlas materialized team plan"],
  ["ols-stand-in-predictions", "Fixture stand-in prediction model"],
];

export function evidenceRefs(sources: string[]): EvidenceRef[] {
  return sources.map((source) => ({
    label:
      SOURCE_LABELS.find(([table]) => source.includes(table))?.[1] ?? source,
    source_id: source,
  }));
}

export function runSummary(run: RunRecord): RunSummary {
  return {
    run_id: run.id,
    sequence: run.sequence,
    base_run_id: run.baseRunId,
    budget_cents: Number(run.budgetCents),
    source: run.source as RunSource,
    created_at: run.createdAt.toISOString(),
  };
}

export function allocationRun(
  run: RunRecord,
  artifact: AllocationArtifact,
  modelId: string | null,
): AllocationRun {
  return {
    ...runSummary(run),
    schema_version: 1,
    data_mode: artifact.data_mode,
    scenario_id: run.scenarioId,
    snapshot_id: artifact.snapshot_id,
    model_id: modelId,
    rule_version: artifact.rule_version,
    cost_assumption_version: artifact.cost_assumption_version,
    budget_cents: artifact.budget_cents,
    proposed_cents: artifact.proposed_cents,
    remaining_cents: artifact.remaining_cents,
    constraint_status: artifact.constraint_status,
    rows: artifact.rows.map((row) => ({
      geoid: row.geoid,
      county_name: row.county_name,
      intervention: row.intervention,
      status: row.status,
      candidate_units: row.candidate_units,
      funded_units: row.funded_units,
      unit_cost_cents: row.unit_cost_cents,
      cost_cents: row.cost_cents,
      potential_households: row.potential_households,
      reason_codes: row.reason_codes,
      reason: reasonText(row.reason_codes),
    })),
    equity_audit: {
      run_id: run.id,
      status: artifact.equity_audit.status,
      comparison_scope: artifact.equity_audit.comparison_scope ?? null,
      groups: artifact.equity_audit.groups,
      reason: artifact.equity_audit.reason,
    },
  };
}

function recommendation(rows: AllocationRun["rows"]) {
  return rows
    .map((row) => {
      if (row.intervention === "tablet_kit") {
        return row.status === "conditional"
          ? `Up to ${row.candidate_units.toLocaleString("en-US")} tablet kits, conditional on coverage`
          : "No tablet kits";
      }
      if (row.status === "funded") {
        return `Wireline subsidy for ${row.funded_units.toLocaleString("en-US")} modeled locations`;
      }
      return row.status === "deferred"
        ? "Wireline subsidy deferred"
        : "No wireline subsidy";
    })
    .join("; ");
}

export function evidence(
  run: AllocationRun,
  discovery: DiscoveryArtifact,
): EvidenceResponse {
  const refs = evidenceRefs(discovery.sources);
  const rows: EvidenceRow[] = discovery.rows.map((tract) => {
    const tractRows = run.rows.filter((row) => row.geoid === tract.geoid);
    return {
      census_tract_geoid: tract.geoid,
      county_fips: tract.county_fips,
      county_name: tract.county_name,
      tract_label: tract.tract_label ?? `Tract ${tract.geoid.slice(5)}`,
      predicted_gap_pp: tract.predicted_gap_pp,
      observed_gap_pp: tract.observed_gap_pp,
      routine_checkup_pct: tract.routine_checkup_pct,
      state_mean_checkup_pct: tract.state_mean_checkup_pct,
      drivers: tract.drivers.slice(0, 3),
      recommendation: recommendation(tractRows),
      verification_status: tractRows.some((row) => row.status === "conditional")
        ? "coverage_unverified"
        : "not_required",
      reason_codes: [...new Set(tractRows.flatMap((row) => row.reason_codes))],
      total_households: tract.total_households,
      hh_cellular_data_only_count: tract.hh_cellular_data_only_count,
      hh_no_computing_device_count: tract.hh_no_computing_device_count,
      hh_no_internet_access_count: tract.hh_no_internet_access_count,
      total_bsl_locations: tract.total_bsl_locations,
      unserved_bsl_under_25_3_count: tract.unserved_bsl_under_25_3_count,
      nearest_safety_net_name: tract.nearest_safety_net_name,
      nearest_safety_net_km: tract.nearest_safety_net_km,
      nearest_closed_facility_name: tract.nearest_closed_facility_name,
      nearest_closure_km: tract.nearest_closure_km,
      evidence_refs: refs,
    };
  });
  // Ranked by predicted gap, highest first; tracts without one go last.
  rows.sort(
    (a, b) =>
      (b.predicted_gap_pp ?? -Infinity) - (a.predicted_gap_pp ?? -Infinity) ||
      a.census_tract_geoid.localeCompare(b.census_tract_geoid),
  );
  return {
    run_id: run.run_id,
    snapshot_id: discovery.snapshot_id,
    model_id: discovery.model_id ?? null,
    prediction_source: discovery.prediction_source,
    rows,
  };
}

export function reports(
  run: AllocationRun,
  proposalId: string | null,
): ProjectedReports {
  const spend = (intervention: string) =>
    run.rows
      .filter(
        (row) => row.status === "funded" && row.intervention === intervention,
      )
      .reduce((sum, row) => sum + row.cost_cents, 0);
  const reach = run.rows.some((row) => row.potential_households !== null)
    ? run.rows.reduce((sum, row) => sum + (row.potential_households ?? 0), 0)
    : null;
  return {
    run_id: run.run_id,
    budget_cents: run.budget_cents,
    proposed_cents: run.proposed_cents,
    remaining_cents: run.remaining_cents,
    spending_by_intervention: {
      wireline_subsidy: spend("wireline_subsidy"),
      tablet_kit: spend("tablet_kit"),
    },
    estimated_household_reach: reach,
    reach_unavailable_reason: reach === null ? REACH_UNAVAILABLE : null,
    equity_audit: run.equity_audit,
    proposal_id: proposalId,
  };
}
