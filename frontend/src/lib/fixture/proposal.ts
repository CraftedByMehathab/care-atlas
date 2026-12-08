/**
 * Fixture Proposal specialist: builds a cited draft from one saved run and its
 * funded-cohort audit. Text is assembled from the run's numbers by template,
 * not by a model. `[n]` markers index `evidence_refs` from 1.
 */
import { ALL_REFS, COSTS, IMPACT, MODEL, RULES } from "./engine";
import type { AllocationRun, EvidenceRow, Proposal, ProposalSection } from "@/lib/types";
import { checkupRate, pts, vsState } from "@/lib/format";

const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export function buildProposal(id: string, version: number, run: AllocationRun, ev: EvidenceRow[]): Proposal {
  const byId = new Map(ev.map((e) => [e.census_tract_geoid, e]));
  const name = (g: string) => `${byId.get(g)!.inputs.tract_label}, ${byId.get(g)!.inputs.county_name} County`;
  const funded = run.rows.filter((r) => r.status === "funded");
  const conditional = run.rows.filter((r) => r.status === "conditional");
  const deferred = run.rows.filter((r) => r.status === "deferred");
  const deferredWire = deferred.filter((r) => r.intervention === "wireline_subsidy");
  const locations = funded.reduce((a, r) => a + r.units, 0);
  const kits = conditional.reduce((a, r) => a + r.units, 0);
  const audit = run.equity_audit;
  const cap = run.constraints.max_tablet_tracts;
  const adjusted = run.rows.filter((r) => r.override);
  const impactMode = run.constraints.ranking === "impact";

  const refs = [
    ALL_REFS.find((r) => r.id === "model")!,
    ALL_REFS.find((r) => r.id === "places")!,
    ALL_REFS.find((r) => r.id === "fcc")!,
    ALL_REFS.find((r) => r.id === "acs")!,
    { id: "rules", label: `Match rules ${RULES.version}`, source: "frontend fixture; to be confirmed by the data owner" },
    { id: "costs", label: `Cost assumptions ${COSTS.version}`, source: "frontend fixture; to be confirmed by the grants office" },
    { id: "audit", label: `Equity audit for ${run.run_id}`, source: `computed after allocation on snapshot ${run.snapshot_id}` },
  ];

  const sections: ProposalSection[] = [
    {
      id: "summary",
      heading: "Recommendation",
      paragraphs: [
        `From a hypothetical grant budget of ${usd(run.budget_cents)}, fund ${funded.length} wireline subsidy project${funded.length === 1 ? "" : "s"} totalling ${usd(run.proposed_cents)} to reach ${locations.toLocaleString("en-US")} locations modeled as lacking adequate broadband [3]. ${usd(run.remaining_cents)} stays unallocated.`,
        ...(impactMode ? [`On placeholder assumptions, this could mean about ${run.expected_impact.checkups_mid} more adults with a yearly checkup (range ${run.expected_impact.checkups_low} to ${run.expected_impact.checkups_high}). Treat that as a planning assumption, not a forecast.`] : []),
        conditional.length
          ? `Hold ${conditional.length} cellular tablet kit candidate${conditional.length === 1 ? "" : "s"} (${kits.toLocaleString("en-US")} kits, ${usd(run.conditional_cents)} if all proceed) as conditional. No funds are committed to them until cellular coverage is verified [4][5].`
          : `No tablet kit candidates are held as conditional in this run.`,
      ],
    },
    {
      id: "investments",
      heading: "Recommended investments",
      paragraphs: funded.length ? [] : ["No project fits this budget. The run has no funded rows."],
      bullets: funded.map(
        (r) =>
          `${name(r.geoid)}: wireline subsidy for ${r.units} locations, ${usd(r.cost_cents)}. Predicted checkup rate ${checkupRate(byId.get(r.geoid)!.inputs.state_checkup_benchmark_pct, byId.get(r.geoid)!.predicted_gap_pp)}, ${vsState(byId.get(r.geoid)!.predicted_gap_pp, true)} [1].`,
      ),
    },
    {
      id: "rationale",
      heading: "Rationale",
      paragraphs: [
        `Tracts are ranked by how far their predicted routine checkup rate falls below the state rate [1][2]. The prediction is a fixture regression on 65 tracts. Its leave-one-out error is ${MODEL.loo_mae_pp} points, about the same as the ${MODEL.baseline_mae_pp} points from predicting the sample average, so the ranking should be read as provisional.`,
        `Each tract is matched to an intervention by its measured barrier [5]. Where at least ${RULES.wireline_min_unserved_share * 100}% of locations are modeled as lacking adequate broadband and the predicted checkup rate is below the state rate, the match is a wireline subsidy. Where fixed service is mostly available but at least ${RULES.tablet_min_no_device_share * 100}% of households have no device, the match is a tablet kit. Model drivers are associations and do not show cause.`,
        `${impactMode ? `The planner chose to rank projects by impact per dollar: expected additional adults with a yearly checkup for each dollar spent. That estimate rests on placeholder assumptions (${IMPACT.version}): ${IMPACT.wireline_conversion.mid * 100}% of reached adults without a checkup would get one once connected (range ${IMPACT.wireline_conversion.low * 100}% to ${IMPACT.wireline_conversion.high * 100}%), weighted up where the nearest clinic is far. These figures are not derived from the data and need evidence before the board relies on them.` : `The planner chose to rank projects by need. Projects are scored ${COSTS.weight_need * 100}% on predicted need, ${COSTS.weight_reach * 100}% on units reached and ${COSTS.weight_efficiency * 100}% on units per dollar.`} Projects are then funded whole in that order [6].${adjusted.length ? " Planner adjustments are applied before the score order and are listed below." : ""}`,
      ],
    },
    {
      id: "tradeoffs",
      heading: "Trade-offs",
      paragraphs: [
        deferredWire.length
          ? `${deferredWire.length} wireline candidate${deferredWire.length === 1 ? " is" : "s are"} deferred because ${deferredWire.length === 1 ? "it does" : "they do"} not fit the remaining budget. Funding all of them would need a further ${usd(deferredWire.reduce((a, r) => a + r.cost_cents, 0))}.`
          : `No wireline candidate is deferred at this budget.`,
        cap !== null
          ? `Tablet kits are capped at ${cap} tracts. ${deferred.filter((r) => r.reason_codes.includes("TABLET_CAP_REACHED")).length} tablet candidate(s) fall outside the cap.`
          : `No cap is applied to tablet kit tracts.`,
        `Household reach is not estimated for wireline projects: the data counts locations, not households served.`,
      ],
      bullets: deferredWire.map((r) => `${name(r.geoid)}: ${r.reason}`),
    },
    ...(adjusted.length
      ? [
          {
            id: "adjustments",
            heading: "Planner adjustments",
            paragraphs: [
              `The planner changed ${adjusted.length} recommendation${adjusted.length === 1 ? "" : "s"} from the scored order. Each change and its stated reason is listed so the board can see where judgement was applied.`,
            ],
            bullets: adjusted.map(
              (r) => `${name(r.geoid)}: ${r.override!.action === "include" ? "added" : "removed"} by the planner. Reason given: ${r.override!.reason} Result in this run: ${r.status === "funded" ? "proposed" : r.status}.`,
            ),
          },
        ]
      : []),
    {
      id: "equity",
      heading: "Equity findings",
      paragraphs:
        audit.status === "available"
          ? [
              `The audit compares the ${audit.tract_count} funded tract${audit.tract_count === 1 ? "" : "s"} with the covered Mississippi sample of 65 tracts after the allocation was calculated [7]. Audit demographics are not used in the prediction or the ranking.`,
            ]
          : [`Equity audit unavailable: ${audit.reason}`],
      bullets:
        audit.status === "available"
          ? audit.groups.map(
              (g) => `${g.label}: ${pct(g.selected_share)} in funded tracts against ${pct(g.baseline_share)} in the sample (${pts(g.delta_pp)}).`,
            )
          : [],
    },
    {
      id: "evaluation",
      heading: "How success will be evaluated",
      paragraphs: [
        `Approval freezes this proposal version, the allocation run and the KPI baselines and targets. Delivery is measured by locations connected and kits distributed, adoption by active households (target 80% of enrolled at 90 days), and outcomes by telehealth use and the routine checkup rate when follow-up observations arrive.`,
        `Before-and-after changes will be descriptive. A causal claim would need a comparison design.`,
      ],
    },
  ];

  const outstanding = [
    ...(funded.length ? [`Grant eligibility of the locations without broadband in ${funded.length} funded tract${funded.length === 1 ? "" : "s"}.`] : []),
    ...(conditional.length ? [`Cellular coverage in ${conditional.length} conditional tablet tract${conditional.length === 1 ? "" : "s"}.`] : []),
    "Unit costs and per-tract caps with the grants office.",
    "Evidence for the assumed lift in checkups from a connection or a tablet kit.",
    "Replace the fixture prediction with the BigQuery ML model and its held-out metrics.",
  ];

  const draft_text = sections
    .map((s) => [`## ${s.heading}`, ...s.paragraphs, ...(s.bullets ?? []).map((b) => `- ${b}`)].join("\n\n"))
    .join("\n\n");

  return {
    proposal_id: id,
    version,
    run_id: run.run_id,
    draft_text,
    evidence_refs: refs,
    approval_event_id: null,
    sections,
    outstanding_verification: outstanding,
  };
}
