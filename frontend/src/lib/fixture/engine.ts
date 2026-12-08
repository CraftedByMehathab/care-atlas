/**
 * Fixture implementation of the Evidence, Allocation and Equity operations.
 *
 * This module stands in for the Python backend in ../agent until it is
 * deployed. It is deterministic and runs server-side only (imported by the
 * route handlers under src/app/api/v1). Replace the route handlers with a
 * proxy to the real service; nothing in src/components imports this file.
 *
 * Every threshold, cost and weight here is a FIXTURE the data and backend
 * owners still have to confirm. They are grouped in RULES and COSTS so the
 * methodology drawer can show them verbatim.
 */
import tractsJson from "@/fixtures/tracts.json";
import modelJson from "@/fixtures/model.json";
import type {
  AllocationRow,
  AllocationRun,
  EquityAudit,
  EquityGroup,
  EvidenceRef,
  EvidenceRow,
  ImpactEstimate,
  ModelCard,
  RankingMode,
  RunConstraints,
} from "@/lib/types";

type Tract = (typeof tractsJson)[number];

export const TRACTS: Tract[] = tractsJson;
export const MODEL = modelJson as ModelCard;
export const SNAPSHOT_ID = "starter-parquet-ms65";

export const RULES = {
  version: "rules-v1-fixture",
  /** Wireline subsidy: modeled unserved share at or above this, and predicted gap above the benchmark. */
  wireline_min_unserved_share: 0.25,
  /**
   * Tablet kit: unserved share below the wireline threshold and at least this
   * share of households without a computing device. No predicted-gap screen:
   * kits are cheap, and need still drives the ranking. Loosened from v0 so the
   * tablet cap scenario has enough candidates to matter.
   */
  tablet_min_no_device_share: 0.05,
  tablet_min_cellular_only_share: 0.08,
  /** A closure in the ten-year log within this distance flags the tract. */
  near_closure_km: 25,
} as const;

export const COSTS = {
  version: "cost-v0-fixture",
  wireline_cents_per_location: 240_000,
  wireline_max_locations_per_tract: 150,
  tablet_cents_per_kit: 55_000,
  tablet_max_kits_per_tract: 200,
  /** Priority score weights from the team playbook. */
  weight_need: 0.6,
  weight_reach: 0.25,
  weight_efficiency: 0.15,
} as const;

/**
 * PLACEHOLDER impact assumptions. None of these is estimated from the data:
 * a single snapshot of 65 tracts cannot show what happens when a household
 * gets broadband or a tablet. They exist so the planner can compare "where is
 * it worst" with "where would the money change most", and must be replaced
 * with published evidence or the grants office's own figures.
 */
export const IMPACT = {
  version: "impact-v0-placeholder",
  /** Share of reached adults WITHOUT a yearly checkup who would get one once connected. */
  wireline_conversion: { low: 0.05, mid: 0.15, high: 0.25 },
  /** Same, for a tablet kit, if cellular coverage turns out to be adequate. */
  tablet_conversion: { low: 0, mid: 0.1, high: 0.2 },
  /** One household per connected location or kit; adults per household comes from the tract. */
  households_per_unit: 1,
  /** A remote option is assumed to matter more the further the nearest safety-net clinic is. */
  distance_multiplier: [
    { under_km: 10, factor: 1 },
    { under_km: 25, factor: 1.25 },
    { under_km: Infinity, factor: 1.5 },
  ],
} as const;

const share = (n: number, d: number) => (d > 0 ? n / d : 0);

export const shares = (t: Tract) => ({
  unserved: share(t.unserved_bsl_count, t.total_bsl_locations),
  no_device: share(t.hh_no_device_count, t.total_households),
  cellular_only: share(t.hh_cellular_only_count, t.total_households),
  no_internet: share(t.hh_no_internet_count, t.total_households),
  no_vehicle: share(t.hh_no_vehicle_count, t.total_households),
});

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

const REFS: Record<string, EvidenceRef> = {
  places: { id: "places", label: "CDC PLACES routine checkup rate", source: "data/cdc_tract_health_utilization.parquet" },
  acs: { id: "acs", label: "ACS household internet, device and vehicle counts", source: "data/acs_income_and_device_ownership.parquet" },
  fcc: { id: "fcc", label: "FCC broadband location tiers (modeled)", source: "data/fcc_broadband_coverage_by_tract.parquet" },
  nppes: { id: "nppes", label: "CMS NPPES active facility registry", source: "data/active_health_facilities_registry.parquet" },
  closures: { id: "closures", label: "Ten-year facility closure log", source: "data/historical_facility_closures_10yr.parquet" },
  model: { id: "model", label: `Predicted gap model ${MODEL.model_id} (fixture)`, source: `snapshot ${SNAPSHOT_ID}` },
};
export const ALL_REFS = Object.values(REFS);

function classify(t: Tract) {
  const s = shares(t);
  const codes: string[] = [];
  const nearClosure = t.nearest_closure_km <= RULES.near_closure_km;
  if (nearClosure) codes.push("NEAR_FACILITY_CLOSURE");
  const infra = s.unserved >= RULES.wireline_min_unserved_share;

  if (infra && t.predicted_gap_pp > 0) {
    codes.unshift("INFRASTRUCTURE_BARRIER", "ELIGIBILITY_UNVERIFIED");
    return {
      recommendation: "wireline_subsidy" as const,
      verification_status: "eligibility_unverified" as const,
      tablet_fit: "infrastructure_first" as const,
      codes,
      nearClosure,
      rationale:
        `${pct(s.unserved)} of broadband-serviceable locations are modeled as lacking adequate broadband below 25/3 Mbps, and the predicted checkup rate is below the state rate. ` +
        `A tablet kit would depend on cellular coverage that is unverified here, so the wireline subsidy is the matched intervention. Grant eligibility of the locations still needs verification.`,
    };
  }
  if (infra) {
    codes.unshift("INFRASTRUCTURE_BARRIER", "PREDICTED_GAP_NOT_ABOVE_BENCHMARK");
    return {
      recommendation: "none" as const,
      verification_status: "not_applicable" as const,
      tablet_fit: "infrastructure_first" as const,
      codes,
      nearClosure,
      rationale:
        `${pct(s.unserved)} of locations are modeled as lacking adequate broadband, but the predicted checkup rate is not below the state rate, so this plan does not prioritize a wireline subsidy here. ` +
        `A tablet kit is not recommended while fixed service is missing and cellular coverage is unverified.`,
    };
  }
  if (s.no_device >= RULES.tablet_min_no_device_share && s.cellular_only >= RULES.tablet_min_cellular_only_share) {
    codes.unshift("DEVICE_BARRIER", "CELLULAR_COVERAGE_UNVERIFIED");
    return {
      recommendation: "tablet_kit" as const,
      verification_status: "coverage_unverified" as const,
      tablet_fit: "candidate" as const,
      codes,
      nearClosure,
      rationale:
        `Fixed broadband is modeled as mostly available (${pct(s.unserved)} of locations without it), yet ${pct(s.no_device)} of households have no computing device and ${pct(s.cellular_only)} rely on cellular data only. ` +
        `A cellular tablet kit addresses the device barrier. It stays conditional until cellular coverage is verified, because this dataset has no cellular coverage measure.`,
    };
  }
  codes.unshift("NO_MATCHED_BARRIER");
  return {
    recommendation: "none" as const,
    verification_status: "not_applicable" as const,
    tablet_fit: "low_device_need" as const,
    codes,
    nearClosure,
    rationale:
      `Fixed broadband is modeled as mostly available (${pct(s.unserved)} of locations without it) and only ${pct(s.no_device)} of households lack a device. ` +
      `Neither intervention matches a measured barrier, so a tablet kit would likely have little effect here.`,
  };
}

let evidenceCache: EvidenceRow[] | null = null;

/** Ranked evidence rows for the 65 covered tracts. Rank 1 has the largest predicted gap. */
export function evidence(): EvidenceRow[] {
  if (evidenceCache) return evidenceCache;
  const ordered = [...TRACTS].sort(
    (a, b) => b.predicted_gap_pp - a.predicted_gap_pp || a.census_tract_geoid.localeCompare(b.census_tract_geoid),
  );
  evidenceCache = ordered.map((t, i) => {
    const c = classify(t);
    return {
      census_tract_geoid: t.census_tract_geoid,
      county_fips: t.county_fips,
      predicted_gap_pp: t.predicted_gap_pp,
      observed_gap_pp: t.observed_gap_pp,
      drivers: t.drivers,
      recommendation: c.recommendation,
      verification_status: c.verification_status,
      reason_codes: c.codes,
      evidence_refs: [REFS.model, REFS.places, REFS.fcc, REFS.acs, REFS.nppes, REFS.closures],
      rationale: c.rationale,
      need_rank: i + 1,
      tablet_fit: c.tablet_fit,
      near_closure: c.nearClosure,
      inputs: {
        tract_label: t.tract_label,
        county_name: t.county_name,
        rural_urban_context: t.rural_urban_context,
        total_population: t.total_population,
        total_households: t.total_households,
        routine_checkup_pct: t.routine_checkup_pct,
        state_checkup_benchmark_pct: t.state_checkup_benchmark_pct,
        total_bsl_locations: t.total_bsl_locations,
        unserved_bsl_count: t.unserved_bsl_count,
        isp_provider_count: t.isp_provider_count,
        hh_no_internet_count: t.hh_no_internet_count,
        hh_cellular_only_count: t.hh_cellular_only_count,
        hh_no_device_count: t.hh_no_device_count,
        hh_no_vehicle_count: t.hh_no_vehicle_count,
        poverty_rate: t.poverty_rate,
        uninsured_adults_pct: t.uninsured_adults_pct,
        nearest_safety_net_km: t.nearest_safety_net_km,
        nearest_safety_net_name: t.nearest_safety_net_name,
        nearest_closure_km: t.nearest_closure_km,
        nearest_closure_name: t.nearest_closure_name,
        nearest_closure_year: t.nearest_closure_year,
        nearest_closure_city: t.nearest_closure_city,
      },
    };
  });
  return evidenceCache;
}

const usd = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

interface Candidate {
  t: Tract;
  intervention: "wireline_subsidy" | "tablet_kit";
  units: number;
  cost: number;
  score: number;
  impact: ImpactEstimate;
}

/** Placeholder estimate of additional adults with a yearly checkup. See IMPACT. */
function estimateImpact(t: Tract, tablet: boolean, units: number, cost: number): ImpactEstimate {
  const adults = units * IMPACT.households_per_unit * share(t.adults_18plus, t.total_households);
  // Predicted share of adults without a routine checkup in this tract.
  const withoutCheckup = 1 - ((t.state_checkup_benchmark_pct ?? 0) - t.predicted_gap_pp / 100);
  const distance = IMPACT.distance_multiplier.find((d) => t.nearest_safety_net_km < d.under_km)!.factor;
  const conv = tablet ? IMPACT.tablet_conversion : IMPACT.wireline_conversion;
  const at = (c: number) => Math.round(adults * withoutCheckup * c * distance * 10) / 10;
  const mid = at(conv.mid);
  return {
    adults_reached: Math.round(adults),
    expected_checkups_low: at(conv.low),
    expected_checkups_mid: mid,
    expected_checkups_high: at(conv.high),
    checkups_per_100k: cost > 0 ? Math.round((mid / (cost / 10_000_000)) * 10) / 10 : 0,
  };
}

function candidates(ranking: RankingMode): Candidate[] {
  const byId = new Map(TRACTS.map((t) => [t.census_tract_geoid, t]));
  const raw = evidence()
    .filter((e) => e.recommendation !== "none")
    .map((e) => {
      const t = byId.get(e.census_tract_geoid)!;
      const wire = e.recommendation === "wireline_subsidy";
      const units = wire
        ? Math.min(t.unserved_bsl_count, COSTS.wireline_max_locations_per_tract)
        : Math.min(t.hh_no_device_count, COSTS.tablet_max_kits_per_tract);
      const cost = units * (wire ? COSTS.wireline_cents_per_location : COSTS.tablet_cents_per_kit);
      return { t, intervention: e.recommendation as Candidate["intervention"], units, cost, score: 0, impact: estimateImpact(t, !wire, units, cost) };
    });
  const scale = (vals: number[]) => {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    return (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0);
  };
  if (ranking === "impact") {
    // Expected additional checkups per dollar, scaled 0–1 for display.
    const per = scale(raw.map((c) => c.impact.expected_checkups_mid / c.cost));
    for (const c of raw) c.score = per(c.impact.expected_checkups_mid / c.cost);
  } else {
    const need = scale(raw.map((c) => c.t.predicted_gap_pp));
    const reach = scale(raw.map((c) => c.units));
    const eff = scale(raw.map((c) => c.units / c.cost));
    for (const c of raw) {
      c.score =
        COSTS.weight_need * need(c.t.predicted_gap_pp) +
        COSTS.weight_reach * reach(c.units) +
        COSTS.weight_efficiency * eff(c.units / c.cost);
    }
  }
  // Stable order: score, then GEOID, so a replay gives the same run.
  return raw.sort((a, b) => b.score - a.score || a.t.census_tract_geoid.localeCompare(b.t.census_tract_geoid));
}

function audit(runId: string, cohort: EquityAudit["cohort"], geoids: string[]): EquityAudit {
  const scope = "Covered Mississippi sample (65 tracts, six counties)";
  if (geoids.length === 0) {
    return {
      run_id: runId,
      status: "unavailable",
      comparison_scope: scope,
      cohort,
      tract_count: 0,
      groups: [],
      reason:
        cohort === "funded"
          ? "No project is proposed for funding in this run, so there is no cohort to compare."
          : "No tract is in this cohort for the selected run.",
    };
  }
  const set = new Set(geoids);
  const sel = TRACTS.filter((t) => set.has(t.census_tract_geoid));
  const sum = (rows: Tract[], f: (t: Tract) => number) => rows.reduce((a, t) => a + f(t), 0);
  const group = (
    metric: string,
    label: string,
    unit: string,
    num: (t: Tract) => number,
    den: (t: Tract) => number,
  ): EquityGroup => {
    const sd = sum(sel, den);
    const bd = sum(TRACTS, den);
    const ss = share(sum(sel, num), sd);
    const bs = share(sum(TRACTS, num), bd);
    return {
      metric,
      label,
      selected_share: ss,
      baseline_share: bs,
      selected_denominator: sd,
      baseline_denominator: bd,
      denominator_unit: unit,
      delta_pp: (ss - bs) * 100,
    };
  };
  const pop = (t: Tract) => t.total_population;
  const hh = (t: Tract) => t.total_households;
  return {
    run_id: runId,
    status: "available",
    comparison_scope: scope,
    cohort,
    tract_count: sel.length,
    reason: null,
    groups: [
      group("audit_black_share", "Black residents", "residents", (t) => t.audit_black_share * t.total_population, pop),
      group("audit_white_share", "White residents", "residents", (t) => t.audit_white_share * t.total_population, pop),
      group("audit_hispanic_share", "Hispanic residents", "residents", (t) => t.audit_hispanic_share * t.total_population, pop),
      group("poverty", "Residents below poverty line", "residents with poverty status", (t) => t.poverty_count, (t) => t.poverty_denominator),
      group("no_vehicle", "Households without a vehicle", "households", (t) => t.hh_no_vehicle_count, hh),
      group("no_internet", "Households without internet", "households", (t) => t.hh_no_internet_count, hh),
      group("rural", "Residents living in rural tracts", "residents", (t) => (t.rural_urban_context === "Rural" ? t.total_population : 0), pop),
    ],
  };
}

export interface AllocateInput {
  scenario_id: string;
  run_id: string;
  base_run_id: string | null;
  budget_cents: number;
  constraints: RunConstraints;
}

/**
 * Deterministic allocation in integer cents.
 *
 * - The planner's overrides are applied first. An included wireline project is
 *   funded ahead of the score order if it fits; an excluded candidate is
 *   deferred whatever its score. Every override keeps its reason on the row.
 * - Remaining wireline candidates are funded whole, in score order. A project
 *   that does not fit is deferred and the pass continues to smaller ones.
 * - Tablet candidates never draw on the budget in this fixture: cellular
 *   coverage is unverified everywhere, so they stay conditional. The optional
 *   cap keeps the highest-scored N conditional and defers the rest. An
 *   included tablet tract keeps its place regardless of the cap.
 * - Only funded rows count toward proposed spending (contract v1).
 */
export function allocate(input: AllocateInput): AllocationRun {
  const { budget_cents, constraints } = input;
  const cap = constraints.max_tablet_tracts;
  const ov = new Map(constraints.overrides.map((o) => [o.geoid, o]));
  let remaining = budget_cents;
  let tabletsKept = 0;
  let capBinding = false;
  type Outcome = Pick<AllocationRow, "status" | "potential_households" | "reason_codes" | "reason">;
  const outcome = new Map<string, Outcome>();
  const ranked = candidates(constraints.ranking);

  const decide = (c: Candidate): Outcome => {
    const o = ov.get(c.t.census_tract_geoid);
    const tablet = c.intervention === "tablet_kit";
    const households = tablet ? c.units : null;
    if (o?.action === "exclude") {
      return { status: "deferred", potential_households: households, reason_codes: ["PLANNER_EXCLUDED"], reason: `Removed by the planner: ${o.reason}` };
    }
    if (tablet) {
      if (o?.action !== "include" && cap !== null && tabletsKept >= cap) {
        capBinding = true;
        return { status: "deferred", potential_households: households, reason_codes: ["TABLET_CAP_REACHED"], reason: `Outside the cap of ${cap} tablet tracts; higher-scored tracts hold the places.` };
      }
      tabletsKept += 1;
      return o?.action === "include"
        ? { status: "conditional", potential_households: households, reason_codes: ["PLANNER_INCLUDED", "CELLULAR_COVERAGE_UNVERIFIED"], reason: `Kept by the planner: ${o.reason} Still conditional: cellular coverage is unverified.` }
        : { status: "conditional", potential_households: households, reason_codes: ["CELLULAR_COVERAGE_UNVERIFIED"], reason: `Cellular coverage unverified, so no funds are committed.` };
    }
    if (c.cost <= remaining) {
      remaining -= c.cost;
      return o?.action === "include"
        ? { status: "funded", potential_households: null, reason_codes: ["PLANNER_INCLUDED", "ELIGIBILITY_UNVERIFIED"], reason: `Added by the planner ahead of the score order: ${o.reason}` }
        : { status: "funded", potential_households: null, reason_codes: ["FITS_BUDGET", "ELIGIBILITY_UNVERIFIED"], reason: `Fits the budget in ${constraints.ranking === "impact" ? "impact" : "need"} order. Location eligibility unverified.` };
    }
    return o?.action === "include"
      ? { status: "deferred", potential_households: null, reason_codes: ["PLANNER_INCLUDED", "EXCEEDS_REMAINING_BUDGET"], reason: `Added by the planner, but it needs ${usd(c.cost)} and only ${usd(remaining)} is available.` }
      : { status: "deferred", potential_households: null, reason_codes: ["EXCEEDS_REMAINING_BUDGET"], reason: `Needs ${usd(c.cost)}; ${usd(remaining)} remained at its turn.` };
  };

  // Included candidates take their turn first; everything else follows in score order.
  const included = ranked.filter((c) => ov.get(c.t.census_tract_geoid)?.action === "include");
  for (const c of [...included, ...ranked.filter((c) => !included.includes(c))]) outcome.set(c.t.census_tract_geoid, decide(c));

  const rows: AllocationRow[] = ranked.map((c, i) => ({
    geoid: c.t.census_tract_geoid,
    intervention: c.intervention,
    cost_cents: c.cost,
    units: c.units,
    score: Math.round(c.score * 1000) / 1000,
    rank: i + 1,
    override: ov.get(c.t.census_tract_geoid) ?? null,
    impact: c.impact,
    ...outcome.get(c.t.census_tract_geoid)!,
  }));

  const ids = (s: AllocationRow["status"][]) => rows.filter((r) => s.includes(r.status)).map((r) => r.geoid);
  const funded = rows.filter((r) => r.status === "funded");
  const proposed = funded.reduce((a, r) => a + r.cost_cents, 0);
  const audits = {
    funded: audit(input.run_id, "funded", ids(["funded"])),
    conditional: audit(input.run_id, "conditional", ids(["conditional"])),
    funded_and_conditional: audit(input.run_id, "funded_and_conditional", ids(["funded", "conditional"])),
  };
  return {
    schema_version: 1,
    data_mode: "fixture",
    scenario_id: input.scenario_id,
    run_id: input.run_id,
    base_run_id: input.base_run_id,
    snapshot_id: SNAPSHOT_ID,
    model_id: MODEL.model_id,
    rule_version: RULES.version,
    cost_assumption_version: COSTS.version,
    budget_cents,
    proposed_cents: proposed,
    remaining_cents: budget_cents - proposed,
    constraint_status: funded.length === 0 ? "no_funded_rows" : capBinding ? "tablet_cap_binding" : "ok",
    rows,
    equity_audit: audits.funded,
    constraints,
    conditional_cents: rows.filter((r) => r.status === "conditional").reduce((a, r) => a + r.cost_cents, 0),
    equity_audits: audits,
    expected_impact: {
      adults_reached: funded.reduce((a, r) => a + r.impact.adults_reached, 0),
      checkups_low: Math.round(funded.reduce((a, r) => a + r.impact.expected_checkups_low, 0)),
      checkups_mid: Math.round(funded.reduce((a, r) => a + r.impact.expected_checkups_mid, 0)),
      checkups_high: Math.round(funded.reduce((a, r) => a + r.impact.expected_checkups_high, 0)),
      assumption_version: IMPACT.version,
    },
  };
}
