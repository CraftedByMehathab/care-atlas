/**
 * SCRIPTED stand-in for Atlas. No model is called.
 *
 * It matches the planner's message to an intent with keywords, builds the
 * answer from the saved run and evidence rows, and returns the contract's
 * stream events. Budget and cap edits go through the same `createRun`
 * operation the budget control uses, so both paths give the same run.
 */
import { contrastingPair } from "@/lib/contrast";
import { checkupRate, driverEffect, pts, vsState } from "@/lib/format";
import { COSTS, MODEL, RULES, evidence, shares, TRACTS } from "./engine";
import { HttpError, createProposal, createRun, getRun, getScenario } from "./store";
import type { AllocationRun, ChatEvent, EvidenceRow, UiHint } from "@/lib/types";

const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
const rate = (e: EvidenceRow) => checkupRate(e.inputs.state_checkup_benchmark_pct, e.predicted_gap_pp);
const nm = (e: EvidenceRow) => `${e.inputs.tract_label} (${e.inputs.county_name})`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export interface AtlasInput {
  message_id: string;
  text: string;
  scenario_id: string;
  base_run_id: string | null;
  selected_geoid: string | null;
}

interface Reply {
  specialist: string;
  text: string;
  hint?: UiHint;
  run?: AllocationRun;
  proposal_id?: string;
}

function parseBudgetCents(t: string): number | null {
  // "from $2 million to $1.4 million" names two amounts; the last one is the new budget.
  const all = [...t.matchAll(/\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(million|mil|mm|m|k|thousand)?\b/gi)];
  let found: number | null = null;
  for (const m of all) {
    const n = parseFloat(m[1].replace(/,/g, ""));
    const unit = (m[2] || "").toLowerCase();
    const dollars = unit.startsWith("m") ? n * 1_000_000 : unit.startsWith("k") || unit.startsWith("t") ? n * 1_000 : n;
    if (!unit && dollars < 1000) continue;
    found = Math.round(dollars * 100);
  }
  return found;
}

function diffText(prev: AllocationRun | null, run: AllocationRun, ev: Map<string, EvidenceRow>): string {
  if (!prev) return "";
  const before = new Map(prev.rows.map((r) => [`${r.geoid}:${r.intervention}`, r.status]));
  const moved = run.rows.filter((r) => before.get(`${r.geoid}:${r.intervention}`) !== r.status);
  if (!moved.length) return " No row changed status compared with the previous run.";
  const by = (from: string, to: string) =>
    moved.filter((r) => before.get(`${r.geoid}:${r.intervention}`) === from && r.status === to).map((r) => nm(ev.get(r.geoid)!));
  const parts: string[] = [];
  const fd = by("funded", "deferred");
  const df = by("deferred", "funded");
  const cd = by("conditional", "deferred");
  const dc = by("deferred", "conditional");
  if (fd.length) parts.push(`${list(fd)} moved from proposed to deferred`);
  if (df.length) parts.push(`${list(df)} moved from deferred to proposed`);
  if (cd.length) parts.push(`${list(cd)} moved from needing a coverage check to deferred`);
  if (dc.length) parts.push(`${list(dc)} moved from deferred to needing a coverage check`);
  return ` Compared with ${prev.run_id}: ${parts.join("; ")}.`;
}

function runSummary(run: AllocationRun): string {
  const f = run.rows.filter((r) => r.status === "funded");
  const c = run.rows.filter((r) => r.status === "conditional");
  const d = run.rows.filter((r) => r.status === "deferred");
  return (
    `With ${usd(run.budget_cents)}, ${f.length} wireline project${f.length === 1 ? " is" : "s are"} proposed for ${usd(run.proposed_cents)} ` +
    `and ${usd(run.remaining_cents)} is unallocated. ${c.length} tablet kit tract${c.length === 1 ? " needs" : "s need"} a cellular coverage check before any money is committed (${usd(run.conditional_cents)} if all pass) ` +
    `and ${d.length} candidate${d.length === 1 ? " is" : "s are"} deferred.`
  );
}

function answer(input: AtlasInput): Reply {
  const t = input.text.toLowerCase();
  const ev = evidence();
  const byId = new Map(ev.map((e) => [e.census_tract_geoid, e]));
  const scenario = getScenario(input.scenario_id);
  const current = scenario.current_run_id ? getRun(scenario.current_run_id) : null;
  const sel = input.selected_geoid ? byId.get(input.selected_geoid) ?? null : null;
  const has = (...words: string[]) => words.some((w) => t.includes(w));

  // Scenario edits first: they create a run.
  const capMatch = t.match(/(?:cap|limit|max)[^\d]*tablet[^\d]*(\d+)/) || t.match(/tablet[^\d]*(?:cap|limit|max)[^\d]*(\d+)/);
  const removeCap = has("remove the cap", "no cap", "remove cap", "uncap");
  const budgetIntent = has("budget", "million", "reduce", "cut", "increase", "invest $", "falls", "drops") && !has("how should");
  const budget = budgetIntent || /\$\s*\d/.test(t) ? parseBudgetCents(input.text.replace(/tablet[^.]*\d+\s*(census\s*)?tracts?/i, "")) : null;
  // "Rank by impact" and "need first" switch how candidates are ordered.
  const rankTo = has("by impact", "impact per dollar", "impact first") ? ("impact" as const) : has("need first", "by need") ? ("need" as const) : null;
  const sameBudget = budget === null || budget === current?.budget_cents;
  if ((capMatch || removeCap || budget !== null || rankTo) && !(current && sameBudget && !capMatch && !removeCap && !rankTo)) {
    const cap = removeCap ? null : capMatch ? parseInt(capMatch[1], 10) : current?.constraints.max_tablet_tracts ?? null;
    const run = createRun(input.scenario_id, {
      budget_cents: budget ?? current?.budget_cents ?? scenario.budget_cents,
      base_run_id: input.base_run_id,
      // A chat edit keeps the planner's manual adjustments from the current run.
      constraints: { max_tablet_tracts: cap, overrides: current?.constraints.overrides ?? [], ranking: rankTo ?? current?.constraints.ranking ?? "need" },
    });
    let text = `Saved as ${run.run_id}. ${runSummary(run)}${diffText(current, run, byId)}`;
    if (capMatch || removeCap) {
      const out = run.rows.filter((r) => r.reason_codes.includes("TABLET_CAP_REACHED"));
      text += cap === null ? " The tablet cap is removed." : ` Tablet kits are capped at ${cap} tracts; ${out.length} candidate${out.length === 1 ? " falls" : "s fall"} outside the cap.`;
    }
    if (rankTo) text += rankTo === "impact" ? ` Candidates are now ordered by expected additional checkups per dollar, which rests on placeholder assumptions: about ${run.expected_impact.checkups_mid} more adults with a yearly checkup (range ${run.expected_impact.checkups_low} to ${run.expected_impact.checkups_high}).` : " Candidates are now ordered by need: lowest predicted checkup rate first.";
    if (run.constraint_status === "no_funded_rows") text += " No project fits this budget, so the equity audit for the proposed cohort is unavailable.";
    return { specialist: "allocation", text, run, hint: { phase: "plan", view: "allocate" } };
  }

  if (has("draft", "memo", "proposal", "defend", "leadership", "board")) {
    if (!current) return { specialist: "proposal", text: "There is no saved run yet. Calculate an allocation first.", hint: { view: "allocate" } };
    if (has("draft", "memo", "write")) {
      const p = createProposal(current.run_id);
      return {
        specialist: "proposal",
        text: `Drafted ${p.proposal_id} v${p.version} from ${current.run_id}. It covers the investments, rationale, trade-offs, equity findings and outstanding verification, each with citations. It is a draft until you choose Approve demo proposal.`,
        proposal_id: p.proposal_id,
        hint: { phase: "plan", view: "proposal" },
      };
    }
    return {
      specialist: "proposal",
      text:
        `Three points make the recommendation defensible. First, every proposed tract has a measured barrier: at least ${RULES.wireline_min_unserved_share * 100}% of locations modeled as lacking adequate broadband. ` +
        `Second, the ranking and the equity audit are separate: demographics are not used to rank, and the audit is run afterwards. ` +
        `Third, the limits are stated: the prediction is a weak fixture (error ${MODEL.loo_mae_pp} points against ${MODEL.baseline_mae_pp} points for the sample average), eligibility and coverage are unverified, and costs are assumptions. The Proposal view has the cited draft.`,
      hint: { phase: "plan", view: "proposal" },
    };
  }

  if (has("accura", "how good", "model", "trust", "reliable", "error")) {
    return {
      specialist: "evidence",
      text:
        `The predicted gap comes from a fixture regression on the 65 covered tracts, standing in for the BigQuery ML model. Its leave-one-out mean absolute error is ${MODEL.loo_mae_pp} points. ` +
        `Predicting the sample average for every tract gives ${MODEL.baseline_mae_pp} points, so the model adds very little (leave-one-out R² ${MODEL.loo_r2}, in-sample R² ${MODEL.in_sample_r2}). ` +
        `Treat the ranking as provisional and the drivers as associations. The methodology drawer shows observed against predicted values.`,
      hint: { open: "methodology" },
    };
  }

  if (has("evaluat", "success", "measure", "kpi")) {
    return {
      specialist: "evaluation",
      text:
        `Success is tracked in three stages. Delivery: locations connected and kits distributed. Adoption: active households, with a target of 80% of enrolled at 90 days. ` +
        `Outcomes: telehealth use and the routine checkup gap, which stay pending until follow-up data exists. Approving a proposal freezes the baselines and targets; Evaluate then shows a simulated 90-day example (30 of 50 active, 60%, 20 points under target).`,
      hint: { phase: "evaluate", view: "performance" },
    };
  }

  if (has("who lives", "demograph", "equity", "baseline", "prioritized communities", "compare with the covered")) {
    if (!current) return { specialist: "equity", text: "There is no saved run yet, so there is no proposed cohort to audit.", hint: { view: "allocate" } };
    const a = current.equity_audit;
    if (a.status === "unavailable") return { specialist: "equity", text: `The equity audit is unavailable. ${a.reason}`, hint: { view: "equity" } };
    const big = [...a.groups].sort((x, y) => Math.abs(y.delta_pp) - Math.abs(x.delta_pp)).slice(0, 3);
    return {
      specialist: "equity",
      text:
        `In ${current.run_id} the proposed cohort is ${a.tract_count} tract${a.tract_count === 1 ? "" : "s"}, compared with the covered Mississippi sample of 65. The largest differences: ` +
        big.map((g) => `${g.label.toLowerCase()} ${(g.selected_share * 100).toFixed(1)}% against ${(g.baseline_share * 100).toFixed(1)}% (${pts(g.delta_pp)})`).join("; ") +
        `. The audit is a review after allocation; these measures are not used to rank tracts.`,
      hint: { phase: "plan", view: "equity" },
    };
  }

  if (has("unfunded", "remain", "deferred", "left out", "not funded")) {
    if (!current) return { specialist: "allocation", text: "There is no saved run yet.", hint: { view: "allocate" } };
    const d = current.rows.filter((r) => r.status === "deferred");
    const c = current.rows.filter((r) => r.status === "conditional");
    return {
      specialist: "allocation",
      text:
        `${d.length} candidate${d.length === 1 ? " is" : "s are"} deferred in ${current.run_id}` +
        (d.length ? `: ${list(d.slice(0, 6).map((r) => nm(byId.get(r.geoid)!)))}${d.length > 6 ? " and others" : ""}.` : ".") +
        ` ${c.length} tablet tract${c.length === 1 ? " is" : "s are"} waiting on a cellular coverage check, with no funds committed. ` +
        `A further ${ev.filter((e) => e.recommendation === "none").length} tracts have no matched intervention and are not in the allocation.`,
      hint: { phase: "plan", view: "allocate", filter: { status: "deferred" } },
    };
  }

  if (has("closure", "closed", "lost")) {
    const near = ev.filter((e) => e.near_closure).sort((a, b) => a.inputs.nearest_closure_km - b.inputs.nearest_closure_km);
    return {
      specialist: "evidence",
      text:
        `${near.length} of the 65 tracts are within ${RULES.near_closure_km} km of a facility in the ten-year closure log. The closest are ` +
        list(near.slice(0, 4).map((e) => `${nm(e)} at ${e.inputs.nearest_closure_km} km from ${e.inputs.nearest_closure_name}`)) +
        `. Distances are straight-line from the tract's reference point.`,
      hint: { phase: "plan", view: "discover", layer: "facilities", filter: { barrier: "closure" } },
    };
  }

  if (has("ineffective", "not work", "wouldn't work", "would not work")) {
    const infra = ev.filter((e) => e.tablet_fit === "infrastructure_first").length;
    const low = ev.filter((e) => e.tablet_fit === "low_device_need").length;
    return {
      specialist: "evidence",
      text:
        `Tablet kits are a poor fit in two groups. In ${infra} tracts at least ${RULES.wireline_min_unserved_share * 100}% of locations are modeled as lacking adequate broadband, so fixed service is the binding barrier and a kit would rely on unverified cellular coverage. ` +
        `In ${low} tracts fewer than ${RULES.tablet_min_no_device_share * 100}% of households lack a device, so there is little device gap to close. No cellular coverage measure exists in this dataset, so every tablet recommendation is conditional.`,
      hint: { phase: "plan", view: "discover", layer: "interventions", filter: { barrier: "tablet_unfit" } },
    };
  }

  if (has("infrastructure", "wireline", "broadband")) {
    const w = ev.filter((e) => e.recommendation === "wireline_subsidy");
    return {
      specialist: "evidence",
      text:
        `Infrastructure is the matched barrier in ${w.length} tracts: at least ${RULES.wireline_min_unserved_share * 100}% of locations modeled as lacking adequate broadband and a predicted checkup rate below the state rate. The highest-need ones are ` +
        list(w.slice(0, 3).map((e) => `${nm(e)} with ${pct(shares(TRACTS.find((x) => x.census_tract_geoid === e.census_tract_geoid)!).unserved)} without broadband`)) +
        `. Broadband availability is modeled from FCC location tiers.`,
      hint: { phase: "plan", view: "discover", layer: "broadband", filter: { barrier: "infrastructure" } },
    };
  }

  if (has("device", "tablet", "afford")) {
    const d = ev.filter((e) => e.recommendation === "tablet_kit");
    return {
      specialist: "evidence",
      text:
        `Devices are the matched barrier in ${d.length} tracts: fixed broadband is modeled as mostly available but at least ${RULES.tablet_min_no_device_share * 100}% of households have no computing device. ` +
        `Examples: ${list(d.slice(0, 3).map((e) => `${nm(e)} with ${pct(e.inputs.hh_no_device_count / e.inputs.total_households)} without a device`))}. ` +
        `Affordability is not measured directly; poverty rate and households without internet are the closest signals. No money is committed to any tablet candidate until cellular coverage there is confirmed.`,
      hint: { phase: "plan", view: "discover", layer: "devices", filter: { barrier: "device" } },
    };
  }

  if (has("compare", "contrast", "difference between", "why do")) {
    const best = contrastingPair(ev)!;
    const [a, b] = best;
    return {
      specialist: "evidence",
      text:
        `${nm(a)} and ${nm(b)} have nearly the same predicted checkup rate (${rate(a)} and ${rate(b)}) but different barriers. ` +
        `In ${a.inputs.tract_label}, ${pct(a.inputs.unserved_bsl_count / a.inputs.total_bsl_locations)} of locations are modeled as lacking adequate broadband, so the match is a wireline subsidy. ` +
        `In ${b.inputs.tract_label}, only ${pct(b.inputs.unserved_bsl_count / b.inputs.total_bsl_locations)} lack broadband but ${pct(b.inputs.hh_no_device_count / b.inputs.total_households)} of households have no device, so the match is a tablet kit, conditional on cellular coverage. I have opened them side by side.`,
      hint: { phase: "plan", view: "discover", select_geoid: a.census_tract_geoid, compare_geoid: b.census_tract_geoid },
    };
  }

  if (sel && has("this tract", "this community", "selected", "why", "explain", "tell me about")) {
    const d = sel.drivers.map((x) => `${x.feature.replace(/_/g, " ")} (${driverEffect(x.signed_contribution_pp)})`);
    return {
      specialist: "evidence",
      text:
        `${nm(sel)} ranks ${sel.need_rank} of 65 with a predicted checkup rate of ${rate(sel)}, ${vsState(sel.predicted_gap_pp, true)} (measured ${checkupRate(sel.inputs.state_checkup_benchmark_pct, sel.observed_gap_pp)}). ` +
        `The features most associated with that prediction are ${list(d)}. ${sel.rationale}`,
      hint: { phase: "plan", view: "discover", select_geoid: sel.census_tract_geoid },
    };
  }

  if (has("barrier", "explain", "driver", "why")) {
    const w = ev.filter((e) => e.recommendation === "wireline_subsidy").length;
    const d = ev.filter((e) => e.recommendation === "tablet_kit").length;
    return {
      specialist: "evidence",
      text:
        `Across the 65 tracts, ${w} match an infrastructure barrier and ${d} match a device barrier; ${65 - w - d} match neither. ` +
        `In the fixture model, a higher share of locations without broadband and more households without a vehicle are associated with a lower predicted checkup rate. These are associations in a weak model, not causes. Select a tract to see its three largest drivers.`,
      hint: { phase: "plan", view: "discover", layer: "predicted_gap" },
    };
  }

  if (has("where should", "invest", "allocate", "how should", "funding", "fund")) {
    if (!current) return { specialist: "allocation", text: "There is no saved run yet. Use the budget control on Allocate to calculate one.", hint: { view: "allocate" } };
    const f = current.rows.filter((r) => r.status === "funded").slice(0, 3);
    return {
      specialist: "allocation",
      text:
        `${runSummary(current)} The top proposed projects are ${list(f.map((r) => `${nm(byId.get(r.geoid)!)} at ${usd(r.cost_cents)}`))}. ` +
        `Costs use fixture assumptions of ${usd(COSTS.wireline_cents_per_location)} per location and ${usd(COSTS.tablet_cents_per_kit)} per kit. Try changing the budget to $1.4 million to see what moves.`,
      hint: { phase: "plan", view: "allocate" },
    };
  }

  if (has("greatest", "highest", "most need", "need", "worst", "rank")) {
    const top = ev.slice(0, 5);
    return {
      specialist: "evidence",
      text:
        `The lowest predicted routine checkup rates are in ${list(top.map((e) => `${nm(e)} at ${rate(e)}`))}, against a state rate of ${checkupRate(top[0].inputs.state_checkup_benchmark_pct, 0)}. ` +
        `${top.filter((e) => e.recommendation === "none").length} of these five have no matched intervention, so high need alone does not decide funding.`,
      hint: { phase: "plan", view: "discover", layer: "predicted_gap" },
    };
  }

  return {
    specialist: "atlas",
    text:
      "I can answer from the saved run and tract evidence: where need is greatest, which barrier applies, what changes at a different budget or tablet cap, who lives in proposed tracts, how accurate the model is, and how the plan will be evaluated. Replies in this build are scripted from fixture data.",
  };
}

/** Returns the full event list for one message. The route handler streams it with small delays. */
export function atlasEvents(input: AtlasInput): ChatEvent[] {
  const id = input.message_id;
  try {
    const r = answer(input);
    const events: ChatEvent[] = [{ event: "specialist_started", data: { message_id: id, specialist: r.specialist } }];
    if (r.run) events.push({ event: "run_saved", data: { message_id: id, scenario_id: r.run.scenario_id, run_id: r.run.run_id } });
    for (const chunk of r.text.match(/\S+\s*/g) ?? []) events.push({ event: "answer_delta", data: { message_id: id, text: chunk } });
    events.push({
      event: "completed",
      data: { message_id: id, run_id: r.run?.run_id ?? null, proposal_id: r.proposal_id ?? null, ui_hint: r.hint },
    });
    return events;
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, "internal", "Atlas could not answer.");
    return [
      { event: "specialist_started", data: { message_id: id, specialist: "allocation" } },
      { event: "failed", data: { message_id: id, code: err.code, message: err.message, retryable: err.retryable, request_id: `req_${id}` } },
    ];
  }
}
