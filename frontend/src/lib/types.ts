/**
 * Types for the proposed v1 frontend–backend contract
 * (docs/frontend-backend-contract.md).
 *
 * Units: money is integer USD cents, shares are 0–1, gaps are percentage
 * points, GEOIDs are 11-digit strings, county FIPS are 5-digit strings.
 *
 * Fields marked "extension" are not in the contract yet. They are listed in
 * frontend/README.md so the backend owner can accept or reject them.
 */

export type DataMode = "live" | "fixture";
export type Intervention = "wireline_subsidy" | "tablet_kit";
export type Recommendation = Intervention | "none";
export type RowStatus = "funded" | "conditional" | "deferred" | "ineligible";
export type VerificationStatus =
  | "eligibility_unverified"
  | "coverage_unverified"
  | "not_applicable";

export interface Driver {
  feature: string;
  signed_contribution_pp: number;
}

export interface EvidenceRef {
  id: string;
  label: string;
  source: string;
}

/** Raw tract measures behind an evidence row. Extension: the contract only names the summary fields. */
export interface TractInputs {
  tract_label: string;
  county_name: string;
  rural_urban_context: string;
  total_population: number;
  total_households: number;
  routine_checkup_pct: number | null;
  state_checkup_benchmark_pct: number | null;
  total_bsl_locations: number;
  unserved_bsl_count: number;
  isp_provider_count: number;
  hh_no_internet_count: number;
  hh_cellular_only_count: number;
  hh_no_device_count: number;
  hh_no_vehicle_count: number;
  poverty_rate: number;
  uninsured_adults_pct: number;
  nearest_safety_net_km: number;
  nearest_safety_net_name: string;
  nearest_closure_km: number;
  nearest_closure_name: string;
  nearest_closure_year: number;
  nearest_closure_city: string;
}

export interface EvidenceRow {
  census_tract_geoid: string;
  county_fips: string;
  predicted_gap_pp: number;
  observed_gap_pp: number;
  drivers: Driver[];
  recommendation: Recommendation;
  verification_status: VerificationStatus;
  reason_codes: string[];
  evidence_refs: EvidenceRef[];
  /** Extension: human-readable rationale for the recommendation. */
  rationale: string;
  /** Extension: rank by predicted gap, 1 = largest. */
  need_rank: number;
  /** Extension: why a tablet kit is or is not a fit here. */
  tablet_fit: "candidate" | "infrastructure_first" | "low_device_need";
  /** Extension: within 25 km of a facility closure in the ten-year log. */
  near_closure: boolean;
  /** Extension. */
  inputs: TractInputs;
}

export interface AllocationRow {
  geoid: string;
  intervention: Intervention;
  status: RowStatus;
  cost_cents: number;
  /** Null when household reach cannot be supported by the data. */
  potential_households: number | null;
  reason_codes: string[];
  reason: string;
  /** Extension: units the cost is based on (locations or kits). */
  units: number;
  /** Extension: 0–1 priority score and 1-based rank within the run. */
  score: number;
  rank: number;
  /** Extension: the planner's adjustment applied to this row, if any. */
  override: Override | null;
  /** Extension: placeholder impact estimate for this project. */
  impact: ImpactEstimate;
}

export interface EquityGroup {
  metric: string;
  label: string;
  selected_share: number;
  baseline_share: number;
  selected_denominator: number;
  baseline_denominator: number;
  denominator_unit: string;
  delta_pp: number;
}

export interface EquityAudit {
  run_id: string;
  status: "available" | "unavailable";
  comparison_scope: string;
  /** Extension: which rows form the selected cohort. */
  cohort: "funded" | "conditional" | "funded_and_conditional";
  tract_count: number;
  groups: EquityGroup[];
  reason: string | null;
}

/**
 * Extension: a planner's manual adjustment to the recommended plan.
 * "include" puts a candidate ahead of the score order; "exclude" takes it out.
 * The reason is required and is carried into the proposal.
 */
export interface Override {
  geoid: string;
  action: "include" | "exclude";
  reason: string;
}

/** Extension: scenario constraints beyond the budget. */
export interface RunConstraints {
  max_tablet_tracts: number | null;
  overrides: Override[];
  /**
   * How candidates are ordered. "need" puts the lowest predicted checkup rate
   * first. "impact" orders by expected additional checkups per dollar, which
   * rests on placeholder assumptions (see ImpactEstimate).
   */
  ranking: RankingMode;
}

export type RankingMode = "need" | "impact";

/**
 * Extension: a PLACEHOLDER estimate of what a project would add, not a
 * measured or modeled result. Units: adults, and additional adults with a
 * routine checkup per year. low/mid/high come from the assumed range.
 */
export interface ImpactEstimate {
  adults_reached: number;
  expected_checkups_low: number;
  expected_checkups_mid: number;
  expected_checkups_high: number;
  /** Mid estimate per $100,000 of cost. */
  checkups_per_100k: number;
}

export interface AllocationRun {
  schema_version: 1;
  data_mode: DataMode;
  scenario_id: string;
  run_id: string;
  base_run_id: string | null;
  snapshot_id: string;
  model_id: string;
  rule_version: string;
  cost_assumption_version: string;
  budget_cents: number;
  proposed_cents: number;
  remaining_cents: number;
  constraint_status: "ok" | "no_funded_rows" | "tablet_cap_binding";
  rows: AllocationRow[];
  equity_audit: EquityAudit;
  /** Extension. */
  constraints: RunConstraints;
  /** Extension: cost of conditional rows. Not part of proposed spending. */
  conditional_cents: number;
  /** Extension: placeholder impact of the funded rows, summed. */
  expected_impact: { adults_reached: number; checkups_low: number; checkups_mid: number; checkups_high: number; assumption_version: string };
  /** Extension: audits for the other cohorts, keyed by cohort. */
  equity_audits: Record<EquityAudit["cohort"], EquityAudit>;
}

export interface Scenario {
  scenario_id: string;
  session_id: string;
  current_run_id: string | null;
  state_code: string;
  county_fips: string[];
  budget_cents: number;
  /** Extension: evaluation this scenario revises, if any. */
  source_evaluation_id: string | null;
}

export interface ProposalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface Proposal {
  proposal_id: string;
  version: number;
  run_id: string;
  draft_text: string;
  evidence_refs: EvidenceRef[];
  approval_event_id: string | null;
  /** Extension: the draft split into sections. `[n]` markers index evidence_refs from 1. */
  sections: ProposalSection[];
  outstanding_verification: string[];
}

export interface Approval {
  approval_event_id: string;
  proposal_id: string;
  version: number;
  run_id: string;
}

export type KpiStage = "delivery" | "adoption" | "outcome";

export interface Kpi {
  id: string;
  stage: KpiStage;
  name: string;
  unit: string;
  baseline: number | null;
  target: number | null;
  observed: number | null;
  numerator: number | null;
  denominator: number | null;
  denominator_label: string;
  variance: number | null;
  variance_unit: string;
  source: string;
  mode: "simulated" | "pending";
  note: string | null;
}

export interface EquityOutcome {
  label: string;
  status: "available" | "unavailable";
  cohort: string;
  enrolled: number | null;
  active: number | null;
  rate: number | null;
  reason: string | null;
}

export interface EvaluationRecommendation {
  id: string;
  title: string;
  detail: string;
  basis: string;
}

export interface Evaluation {
  evaluation_id: string;
  approval_event_id: string;
  proposal_id: string;
  proposal_version: number;
  run_id: string;
  reporting_window: string;
  data_mode: "simulated";
  kpis: Kpi[];
  equity_outcomes: EquityOutcome[];
  recommendations: EvaluationRecommendation[];
}

export interface ModelCard {
  model_id: string;
  data_mode: DataMode;
  kind: string;
  target: string;
  n: number;
  features: string[];
  coefficients: Record<string, number>;
  loo_mae_pp: number;
  baseline_mae_pp: number;
  loo_r2: number;
  in_sample_r2: number;
  residuals: { geoid: string; observed: number; loo_predicted: number }[];
}

/** Extension: where Atlas suggests the workspace should go after an answer. */
export interface UiHint {
  phase?: "plan" | "evaluate";
  view?: string;
  layer?: string;
  filter?: Record<string, string>;
  select_geoid?: string;
  compare_geoid?: string;
  open?: "methodology";
}

export type ChatEvent =
  | { event: "specialist_started"; data: { message_id: string; specialist: string } }
  | { event: "answer_delta"; data: { message_id: string; text: string } }
  | { event: "run_saved"; data: { message_id: string; scenario_id: string; run_id: string } }
  | {
      event: "completed";
      data: { message_id: string; run_id: string | null; proposal_id: string | null; ui_hint?: UiHint };
    }
  | {
      event: "failed";
      data: { message_id: string; code: string; message: string; retryable: boolean; request_id: string };
    };

export interface ApiError {
  error: { code: string; message: string; retryable: boolean; request_id: string };
}
