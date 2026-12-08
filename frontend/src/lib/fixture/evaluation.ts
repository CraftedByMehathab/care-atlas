/**
 * SIMULATED evaluation fixture, keyed to an approval event.
 *
 * Nothing here is measured. Targets and baselines come from the frozen run;
 * "observed" values are examples chosen to match the playbook's 90-day case
 * (30 active households of 50 enrolled, 60% against an 80% target). Healthcare
 * outcomes stay pending because no follow-up observation exists.
 */
import type { AllocationRun, Approval, EquityOutcome, Evaluation, EvidenceRow, Kpi } from "@/lib/types";

export function buildEvaluation(a: Approval, run: AllocationRun, ev: EvidenceRow[]): Evaluation {
  const byId = new Map(ev.map((e) => [e.census_tract_geoid, e]));
  const funded = run.rows.filter((r) => r.status === "funded");
  const conditional = run.rows.filter((r) => r.status === "conditional");
  const plannedLocations = funded.reduce((s, r) => s + r.units, 0);
  const connected = Math.floor(plannedLocations * 0.35);
  const meanGap = funded.length
    ? funded.reduce((s, r) => s + byId.get(r.geoid)!.observed_gap_pp, 0) / funded.length
    : null;

  const bench = ev[0]?.inputs.state_checkup_benchmark_pct ?? null;

  const kpis: Kpi[] = [
    {
      id: "locations_connected",
      stage: "delivery",
      name: "Locations connected",
      unit: "locations",
      baseline: 0,
      target: plannedLocations,
      observed: connected,
      numerator: connected,
      denominator: plannedLocations,
      denominator_label: "locations planned in the approved run",
      variance: connected - plannedLocations,
      variance_unit: "locations",
      source: "Simulated grantee construction report",
      mode: "simulated",
      note: "Construction is expected to run past 90 days; the target is the end-of-grant figure.",
    },
    {
      id: "kits_distributed",
      stage: "delivery",
      name: "Tablet kits distributed (pilot)",
      unit: "kits",
      baseline: 0,
      target: 50,
      observed: 50,
      numerator: 50,
      denominator: 50,
      denominator_label: "kits in the simulated verification pilot",
      variance: 0,
      variance_unit: "kits",
      source: "Simulated distribution log",
      mode: "simulated",
      note: conditional.length
        ? "Example pilot in one conditional tract after coverage verification. The approved run commits no kit funding."
        : "Example pilot. The approved run has no conditional tablet tracts.",
    },
    {
      id: "active_households",
      stage: "adoption",
      name: "Active households at 90 days",
      unit: "% of enrolled",
      baseline: null,
      target: 80,
      observed: 60,
      numerator: 30,
      denominator: 50,
      denominator_label: "households enrolled",
      variance: -20,
      variance_unit: "pp",
      source: "Simulated device activity report",
      mode: "simulated",
      note: "30 of 50 enrolled households were active.",
    },
    {
      id: "telehealth_visits",
      stage: "outcome",
      name: "Households with a telehealth visit",
      unit: "% of active",
      baseline: null,
      target: null,
      observed: null,
      numerator: null,
      denominator: 30,
      denominator_label: "active households",
      variance: null,
      variance_unit: "pp",
      source: "Provider visit records (not yet connected)",
      mode: "pending",
      note: "Pending until a provider data-sharing source is agreed.",
    },
    {
      id: "checkup_gap",
      stage: "outcome",
      name: "Routine checkup rate, proposed tracts",
      unit: "% of adults",
      baseline: meanGap === null || bench === null ? null : Math.round((bench * 100 - meanGap) * 10) / 10,
      target: null,
      observed: null,
      numerator: null,
      denominator: funded.length,
      denominator_label: "proposed tracts (unweighted mean of measured rates)",
      variance: null,
      variance_unit: "pp",
      source: "CDC PLACES, next compatible release",
      mode: "pending",
      note: "Pending until a follow-up PLACES release covers the post-investment period. A change would be descriptive, not causal.",
    },
  ];

  const equity_outcomes: EquityOutcome[] = [
    {
      label: "All enrolled households",
      status: "available",
      cohort: "Households enrolled in the simulated pilot",
      enrolled: 50,
      active: 30,
      rate: 0.6,
      reason: null,
    },
    {
      label: "Rural tracts",
      status: "available",
      cohort: "Enrolled households in rural tracts",
      enrolled: 32,
      active: 17,
      rate: 17 / 32,
      reason: null,
    },
    {
      label: "Urban tracts",
      status: "available",
      cohort: "Enrolled households in urban tracts",
      enrolled: 18,
      active: 13,
      rate: 13 / 18,
      reason: null,
    },
    {
      label: "By race or ethnicity of householder",
      status: "unavailable",
      cohort: "Enrolled households by householder race or ethnicity",
      enrolled: null,
      active: null,
      rate: null,
      reason: "Enrollment records do not collect race or ethnicity, so this comparison is unsupported.",
    },
    {
      label: "Households below the poverty line",
      status: "unavailable",
      cohort: "Enrolled households below the poverty line",
      enrolled: null,
      active: null,
      rate: null,
      reason: "Fewer than 10 households in the cohort; the rate is suppressed.",
    },
  ];

  return {
    evaluation_id: `eval_${a.approval_event_id.slice(4)}`,
    approval_event_id: a.approval_event_id,
    proposal_id: a.proposal_id,
    proposal_version: a.version,
    run_id: a.run_id,
    reporting_window: "Day 0–90 after approval",
    data_mode: "simulated",
    kpis,
    equity_outcomes,
    recommendations: [
      {
        id: "coverage",
        title: "Investigate cellular coverage before the next scenario",
        detail:
          "Activation is 20 points under target. Check signal quality at enrolled addresses, since coverage was unverified when the kits were proposed.",
        basis: "Active households 60% against an 80% target (30 of 50).",
      },
      {
        id: "onboarding",
        title: "Review onboarding for inactive households",
        detail:
          "Contact the 20 inactive households to separate set-up problems from coverage problems. Rural tracts are activating more slowly than urban ones in this example.",
        basis: "Rural 17 of 32 active (53%), urban 13 of 18 active (72%).",
      },
      {
        id: "outcomes",
        title: "Agree a source for healthcare outcomes",
        detail:
          "Telehealth use and the checkup gap cannot be reported yet. Agree provider visit reporting and note the next PLACES release date.",
        basis: "Both outcome KPIs are pending.",
      },
    ],
  };
}
