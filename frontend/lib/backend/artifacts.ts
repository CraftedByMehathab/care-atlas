/**
 * The JSON artifacts Atlas saves, as written by agent/care_atlas/specialists.py.
 * The adapter reads them for authoritative rows and totals.
 */
import type {
  Driver,
  EquityGroup,
  Intervention,
  RowStatus,
} from "@/lib/contract/types";

export interface DiscoveryTract {
  geoid: string;
  county_fips: string;
  county_name: string;
  tract_label?: string;
  routine_checkup_pct: number | null;
  state_mean_checkup_pct: number | null;
  observed_gap_pp: number | null;
  predicted_gap_pp: number | null;
  drivers: Driver[];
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
}

export interface DiscoveryArtifact {
  rows: DiscoveryTract[];
  sources: string[];
  snapshot_id: string;
  prediction_source: string;
  model_id?: string | null;
}

export interface AllocationArtifactRow {
  geoid: string;
  county_name: string;
  intervention: Intervention;
  candidate_units: number;
  funded_units: number;
  status: RowStatus;
  reason_codes: string[];
  cost_cents: number;
  unit_cost_cents: number;
  unit: string;
  potential_households: number | null;
  priority_score?: number;
}

export interface AuditArtifact {
  status: "available" | "unavailable";
  groups: EquityGroup[];
  reason: string | null;
  comparison_scope?: string;
}

export interface AllocationArtifact {
  schema_version: 1;
  data_mode: "live" | "fixture";
  rule_version: string;
  cost_assumption_version: string;
  budget_cents: number;
  proposed_cents: number;
  remaining_cents: number;
  constraint_status: string;
  rows: AllocationArtifactRow[];
  equity_audit: AuditArtifact;
  discovery_uri: string;
  snapshot_id: string;
}

export interface ProposalArtifact {
  allocation_uri: string;
  discovery_uri: string;
  budget_cents: number;
  chart_cents: Record<string, number>;
  funded_wireline_bsls: number;
  conditional_tablet_upper_bound: number;
  sources: string[];
  status: "draft";
  pdf_uri: string;
  csv_uri: string;
}
