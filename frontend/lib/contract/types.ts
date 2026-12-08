/**
 * Payloads of the frontend–backend contract (docs/frontend-backend-contract.md).
 * Amounts are integer USD cents, shares are 0–1 and gaps are percentage points.
 */

export type Intervention = "wireline_subsidy" | "tablet_kit";
export type RowStatus = "funded" | "conditional" | "deferred" | "ineligible";
export type DataMode = "live" | "fixture";
export type RunSource = "control" | "chat";

export interface AllocationRow {
  geoid: string;
  county_name: string;
  intervention: Intervention;
  status: RowStatus;
  candidate_units: number;
  funded_units: number;
  unit_cost_cents: number;
  cost_cents: number;
  /** Always null today: modeled locations are not household counts. */
  potential_households: number | null;
  reason_codes: string[];
  reason: string;
}

export interface EquityGroup {
  metric: string;
  selected_share: number | null;
  baseline_share: number | null;
  selected_denominator: number;
  baseline_denominator: number;
  delta_pp: number | null;
}

export interface EquityAudit {
  run_id: string;
  status: "available" | "unavailable";
  comparison_scope: string | null;
  groups: EquityGroup[];
  reason: string | null;
}

export interface AllocationRun {
  schema_version: 1;
  data_mode: DataMode;
  scenario_id: string;
  run_id: string;
  sequence: number;
  source: RunSource;
  base_run_id: string | null;
  snapshot_id: string;
  model_id: string | null;
  rule_version: string;
  cost_assumption_version: string;
  budget_cents: number;
  proposed_cents: number;
  remaining_cents: number;
  constraint_status: string;
  created_at: string;
  rows: AllocationRow[];
  equity_audit: EquityAudit;
}

/** A run in the scenario's history, without its rows. */
export interface RunSummary {
  run_id: string;
  sequence: number;
  base_run_id: string | null;
  budget_cents: number;
  source: RunSource;
  created_at: string;
}

export interface Scenario {
  scenario_id: string;
  session_id: string;
  state_code: "MS";
  county_fips: string[];
  budget_cents: number;
  current_run_id: string | null;
  created_at: string;
  runs: RunSummary[];
}

export interface Driver {
  feature: string;
  signed_contribution_pp: number;
}

export interface EvidenceRef {
  label: string;
  source_id: string;
}

export interface EvidenceRow {
  census_tract_geoid: string;
  county_fips: string;
  county_name: string;
  tract_label: string;
  predicted_gap_pp: number | null;
  observed_gap_pp: number | null;
  routine_checkup_pct: number | null;
  state_mean_checkup_pct: number | null;
  drivers: Driver[];
  recommendation: string;
  verification_status: "coverage_unverified" | "not_required";
  reason_codes: string[];
  total_households: number | null;
  hh_cellular_data_only_count: number | null;
  hh_no_computing_device_count: number | null;
  hh_no_internet_access_count: number | null;
  total_bsl_locations: number | null;
  unserved_bsl_under_25_3_count: number | null;
  nearest_safety_net_name: string | null;
  nearest_safety_net_km: number | null;
  nearest_closed_facility_name: string | null;
  nearest_closure_km: number | null;
  evidence_refs: EvidenceRef[];
}

export interface EvidenceResponse {
  run_id: string;
  snapshot_id: string;
  model_id: string | null;
  prediction_source: string;
  rows: EvidenceRow[];
}

export interface ProjectedReports {
  run_id: string;
  budget_cents: number;
  proposed_cents: number;
  remaining_cents: number;
  spending_by_intervention: Record<Intervention, number>;
  estimated_household_reach: number | null;
  reach_unavailable_reason: string | null;
  equity_audit: EquityAudit;
  proposal_id: string | null;
}

export interface MemoArtifact {
  artifact_id: string;
  kind: "proposal_pdf" | "proposal_csv";
  content_type: string;
  filename: string;
}

export interface Proposal {
  proposal_id: string;
  version: number;
  run_id: string;
  draft_text: string;
  evidence_refs: EvidenceRef[];
  artifacts: MemoArtifact[];
  approval_event_id: string | null;
  approved_at: string | null;
}

export interface ApprovalEvent {
  approval_event_id: string;
  proposal_id: string;
  version: number;
  run_id: string;
}

export interface MapData {
  width: number;
  height: number;
  state: { d: string };
  counties: {
    county_fips: string;
    county_name: string;
    covered: boolean;
    d: string;
  }[];
  /** Bounding boxes are [minX, minY, maxX, maxY] in map units. */
  tracts: Record<string, { d: string; bbox: number[] }>;
  facilities: { x: number; y: number; name: string; safety_net: boolean }[];
  closures: { x: number; y: number; name: string; closure_year: number }[];
}

export type Specialist = "discovery" | "allocation" | "proposal" | "evaluation";

/** The chat SSE events. Every event also carries `message_id`. */
export type ChatEvent =
  | { event: "specialist_started"; data: { specialist: Specialist } }
  | { event: "answer_delta"; data: { text: string } }
  | { event: "run_saved"; data: { scenario_id: string; run_id: string } }
  | {
      event: "completed";
      data: { run_id: string | null; proposal_id: string | null };
    }
  | {
      event: "failed";
      data: {
        code: string;
        message: string;
        retryable: boolean;
        request_id: string;
      };
    };
