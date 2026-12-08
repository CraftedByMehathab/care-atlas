"use client";

import { useMemo, useState } from "react";
import { INTERVENTION_LABELS, checkupRate, isBelow, num, usd, usdShort, vsState } from "@/lib/format";
import { pts } from "@/lib/format";
import type { AllocationRow, AllocationRun, EvidenceRow, Override, RankingMode, RowStatus } from "@/lib/types";
import { Empty, StatusPill, Tag } from "./ui";

export interface RunError {
  message: string;
  retryable: boolean;
  budget_cents: number;
  cap: number | null;
  overrides: Override[];
  ranking: RankingMode;
}

interface Props {
  run: AllocationRun | null;
  prev: AllocationRun | null;
  evidence: EvidenceRow[] | null;
  calculating: boolean;
  error: RunError | null;
  locked: boolean;
  selected: string | null;
  statusFilter: string;
  onStatusFilter: (s: string) => void;
  onSelect: (g: string) => void;
  onRecalculate: (budgetCents: number, cap: number | null, overrides: Override[], ranking: RankingMode) => void;
  /** A tract whose add/remove form should open, set from the detail panel. */
  adjust: { geoid: string; n: number } | null;
  /** Budget to prefill before the first plan, from the scenario. */
  defaultBudgetCents: number;
  onEquity: () => void;
  onDismissError: () => void;
  onOpenTract: (g: string) => void;
}

const PRESETS = [2_000_000, 1_400_000, 1_000_000];
const fmt = (dollars: number) => dollars.toLocaleString("en-US");
/** Adds thousands separators while typing when the text is a plain whole number. */
const group = (text: string) => {
  const raw = text.replace(/[$,\s]/g, "");
  return /^\d+$/.test(raw) ? fmt(Number(raw)) : text;
};
/** Display word for a status. The contract value `funded` is shown as "proposed": nothing is awarded in a run. */
const label = (s: string) => (s === "funded" ? "proposed" : s === "conditional" ? "needs coverage check" : s);
const RANK_LABEL: Record<RankingMode, string> = { need: "need first", impact: "impact per dollar" };
const key = (r: AllocationRow) => `${r.geoid}:${r.intervention}`;

export default function Allocate(p: Props) {
  const { run, prev } = p;
  const [budget, setBudget] = useState(fmt((run?.budget_cents ?? p.defaultBudgetCents) / 100));
  const [capOn, setCapOn] = useState(run ? run.constraints.max_tablet_tracts !== null : false);
  const [cap, setCap] = useState(String(run?.constraints.max_tablet_tracts ?? 15));

  // When a run arrives from elsewhere (chat, retry), show its inputs in the controls.
  const [seenRun, setSeenRun] = useState(run?.run_id ?? null);
  if (run && run.run_id !== seenRun) {
    setSeenRun(run.run_id);
    setBudget(fmt(run.budget_cents / 100));
    setCapOn(run.constraints.max_tablet_tracts !== null);
    if (run.constraints.max_tablet_tracts !== null) setCap(String(run.constraints.max_tablet_tracts));
  }

  const dollars = Number(budget.replace(/[$,\s]/g, ""));
  const capN = Number(cap);
  const budgetInvalid = budget.trim() === "" || !Number.isFinite(dollars) || dollars < 0;
  const capInvalid = capOn && (!Number.isInteger(capN) || capN < 0);
  const dirty = !!run && (Math.round(dollars * 100) !== run.budget_cents || (capOn ? capN : null) !== run.constraints.max_tablet_tracts);
  const overrides = run?.constraints.overrides ?? [];
  // Before the first plan the choice is held here; afterwards the saved run is the source of truth.
  const [details, setDetails] = useState(false);
  // The tablet cap and ranking choice stay out of the way unless they are in use.
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [firstRanking, setFirstRanking] = useState<RankingMode>("need");
  const ranking = run?.constraints.ranking ?? firstRanking;
  const submit = (d = dollars, c: number | null = capOn ? capN : null, o: Override[] = overrides, r: RankingMode = ranking) => p.onRecalculate(Math.round(d * 100), c, o, r);
  // Impact figures rest on placeholder assumptions, so they only appear when the planner ranks by them.
  const showImpact = ranking === "impact";
  const advanced = showAdvanced || capOn || ranking === "impact";
  const chooseRanking = (r: RankingMode) => {
    if (r === ranking) return;
    if (run) submit(run.budget_cents / 100, run.constraints.max_tablet_tracts, overrides, r);
    else setFirstRanking(r);
  };

  // Adding or removing a tract asks for a reason first; the reason goes into the proposal.
  const [editing, setEditing] = useState<{ geoid: string; action: Override["action"] } | null>(null);
  const [reason, setReason] = useState("");
  const startEdit = (geoid: string, action: Override["action"]) => {
    setEditing({ geoid, action });
    setReason("");
  };
  const [seenAdjust, setSeenAdjust] = useState(0);
  if (p.adjust && run && p.adjust.n !== seenAdjust) {
    setSeenAdjust(p.adjust.n);
    const row = run.rows.find((r) => r.geoid === p.adjust!.geoid);
    if (row && !row.override) startEdit(row.geoid, row.status === "deferred" ? "include" : "exclude");
  }
  const applyEdit = () => {
    if (!editing || !run || reason.trim().length < 3) return;
    submit(run.budget_cents / 100, run.constraints.max_tablet_tracts, [...overrides.filter((o) => o.geoid !== editing.geoid), { ...editing, reason: reason.trim() }]);
    setEditing(null);
  };
  const undo = (geoid: string) => run && submit(run.budget_cents / 100, run.constraints.max_tablet_tracts, overrides.filter((o) => o.geoid !== geoid));

  const byId = useMemo(() => new Map((p.evidence ?? []).map((e) => [e.census_tract_geoid, e])), [p.evidence]);
  const before = useMemo(() => new Map((prev?.rows ?? []).map((r) => [key(r), r.status])), [prev]);
  const changed = useMemo(() => (run && prev ? run.rows.filter((r) => before.get(key(r)) !== r.status) : []), [run, prev, before]);
  const count = (s: RowStatus) => run?.rows.filter((r) => r.status === s).length ?? 0;
  const shown = run?.rows.filter((r) => (p.statusFilter === "all" ? true : p.statusFilter === "changed" ? before.has(key(r)) && before.get(key(r)) !== r.status : r.status === p.statusFilter)) ?? [];

  const funded = run?.rows.filter((r) => r.status === "funded") ?? [];
  const locations = funded.reduce((a, r) => a + r.units, 0);
  const kits = run?.rows.filter((r) => r.status === "conditional").reduce((a, r) => a + r.units, 0) ?? 0;
  const total = run ? Math.max(run.budget_cents, 1) : 1;
  const unmatched = (p.evidence ?? []).filter((e) => e.recommendation === "none").length;

  const moves = (from: RowStatus, to: RowStatus) => changed.filter((r) => before.get(key(r)) === from && r.status === to);
  const name = (g: string) => (byId.get(g) ? `${byId.get(g)!.inputs.tract_label} (${byId.get(g)!.inputs.county_name})` : g);

  return (
    <div className="allocate">
      <section className="scenario" aria-label="Scenario controls">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!budgetInvalid && !capInvalid && !p.locked) submit();
          }}
        >
          <div className="field">
            <label htmlFor="budget">{run ? "Grant budget (hypothetical)" : "How much is there to allocate? (hypothetical)"}</label>
            <div className="input-money">
              <span>$</span>
              <input id="budget" inputMode="numeric" value={budget} onChange={(e) => setBudget(group(e.target.value))} disabled={p.locked} aria-invalid={budgetInvalid} aria-describedby="budget-help" />
            </div>
            <div className="presets">
              {PRESETS.map((d) => (
                <button type="button" key={d} className={`chip ${run?.budget_cents === d * 100 ? "on" : ""}`} disabled={p.locked || p.calculating} onClick={() => { setBudget(fmt(d)); submit(d); }}>
                  {usdShort(d * 100)}
                </button>
              ))}
            </div>
            <div id="budget-help" className={`help ${budgetInvalid ? "err" : ""}`}>
              {budgetInvalid ? "Enter zero or a positive dollar amount." : "Zero is valid and funds nothing."}
            </div>
          </div>
          {advanced ? (
            <>
          <div className="field">
                <label>
                  <input type="checkbox" checked={capOn} onChange={(e) => setCapOn(e.target.checked)} disabled={p.locked} /> Cap tablet kit tracts
                </label>
                <div className="input-inline">
                  <input aria-label="Maximum tablet kit tracts" inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} disabled={!capOn || p.locked} aria-invalid={capInvalid} />
                  <span className="muted">tracts</span>
                </div>
                <div className={`help ${capInvalid ? "err" : ""}`}>{capInvalid ? "Enter a whole number of tracts." : "Keeps the highest-scored tracts; the rest are deferred."}</div>
              </div>
              <div className="field">
                <span className="field-label" id="rank-label">
                  Rank candidates by
                </span>
                <div className="seg" role="radiogroup" aria-labelledby="rank-label">
                  <button type="button" role="radio" aria-checked={ranking === "need"} className={ranking === "need" ? "on" : ""} disabled={p.locked || p.calculating} onClick={() => chooseRanking("need")}>
                    Need first
                  </button>
                  <button type="button" role="radio" aria-checked={ranking === "impact"} className={ranking === "impact" ? "on" : ""} disabled={p.locked || p.calculating} onClick={() => chooseRanking("impact")}>
                    Impact per dollar
                  </button>
                </div>
                <div className="help">
                  {ranking === "need" ? "Lowest predicted checkup rate first: where it is worst." : "Most expected added checkups per dollar. Rests on placeholder assumptions."}
                </div>
              </div>
            </>
          ) : (
            <div className="field">
              <button type="button" className="btn btn-sm btn-ghost more" onClick={() => setShowAdvanced(true)}>
                More options
              </button>
            </div>
          )}
          <div className="field field-go">
            <button className="btn btn-primary" disabled={budgetInvalid || capInvalid || p.calculating || p.locked || (!!run && !dirty)}>
              {p.calculating ? "Working…" : run ? "Recalculate" : "Recommend a plan"}
            </button>
            <div className="help">
              {p.locked ? "This plan is frozen by an approved proposal." : !run ? "The tool recommends; you confirm or adjust." : dirty ? "Saves a new run. Earlier runs stay readable." : "Controls match the saved plan."}
            </div>
          </div>
        </form>
      </section>

      {p.error && (
        <div className="banner banner-error" role="alert">
          <div>
            <strong>The plan could not be calculated.</strong> {p.error.message} {run ? `Showing the last saved run, ${run.run_id} at ${usd(run.budget_cents)}.` : ""}
          </div>
          <div>
            {p.error.retryable && (
              <button className="btn btn-sm" onClick={() => p.onRecalculate(p.error!.budget_cents, p.error!.cap, p.error!.overrides, p.error!.ranking)}>
                Retry {usdShort(p.error.budget_cents)}
              </button>
            )}
            <button className="btn btn-sm btn-ghost" onClick={p.onDismissError}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {!run ? (
        p.calculating ? (
          <div className="skeleton-stack" role="status" aria-label="Calculating the recommended plan">
            <div className="skeleton" style={{ height: 96 }} />
            <div className="skeleton" style={{ height: 320 }} />
          </div>
        ) : (
          <Empty title="No plan yet">
            <p>
              Enter the budget above and choose <b>Recommend a plan</b>. The tool ranks the {(p.evidence ?? []).filter((e) => e.recommendation !== "none").length} candidate tracts and proposes what the budget can cover. You can then add or remove tracts, with a reason that is carried into the proposal.
            </p>
          </Empty>
        )
      ) : (
        <div className={p.calculating ? "busy" : ""} aria-busy={p.calculating}>
          <section className="summary" aria-label="Plan summary">
            <div className="summary-line">
              <span>
                <b>{usd(run.proposed_cents)}</b> of {usd(run.budget_cents)}
              </span>
              <span>
                <b>{count("funded")}</b> proposed
              </span>
              <span>
                <b>{count("conditional")}</b> need a coverage check
              </span>
              <span>
                <b>{count("deferred")}</b> deferred
              </span>
              <span className="muted">{usd(run.remaining_cents)} unallocated</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setDetails((v) => !v)} aria-expanded={details}>
                {details ? "Hide details" : "Details"}
              </button>
            </div>
            <div className="bar bar-thin" role="img" aria-label={`${usd(run.proposed_cents)} proposed, ${usd(run.remaining_cents)} unallocated`}>
              <span className="bar-wire" style={{ width: `${(run.proposed_cents / total) * 100}%` }} />
            </div>
          </section>

          {details && (
            <div className="details">
          <section className="budgetbar" aria-label="Budget use">
                <div className="budgetbar-head">
                  <div>
                    <b>{usd(run.proposed_cents)}</b> proposed of {usd(run.budget_cents)} <Tag kind="fixture">Fixture costs</Tag>
                  </div>
                  <div className="muted mono">
                    {run.run_id}
                    {run.base_run_id ? ` · based on ${run.base_run_id}` : ""}
                  </div>
                </div>
                <div className="bar" role="img" aria-label={`${usd(run.proposed_cents)} proposed for wireline, ${usd(run.remaining_cents)} unallocated`}>
                  <span className="bar-wire" style={{ width: `${(run.proposed_cents / total) * 100}%` }} />
                  <span className="bar-free" style={{ width: `${(run.remaining_cents / total) * 100}%` }} />
                </div>
                <div className="split">
                  <div>
                    <i className="sw bar-wire" /> Wireline subsidies, proposed <b>{usd(run.proposed_cents)}</b>
                    <span className="muted"> · {funded.length} tracts · {num(locations)} locations</span>
                  </div>
                  <div>
                    <i className="sw bar-tab" /> Tablet kits, proposed <b>$0</b>
                    <span className="muted"> · none can be proposed until coverage is verified</span>
                  </div>
                  <div>
                    <i className="sw bar-free" /> Unallocated <b>{usd(run.remaining_cents)}</b>
                  </div>
                  {showImpact && (
                    <div className="impact">
                      Expected result <Tag kind="fixture">Placeholder assumptions</Tag>: about <b>{num(run.expected_impact.checkups_mid)}</b> more adults with a yearly checkup
                      <span className="muted">
                        {" "}
                        (range {num(run.expected_impact.checkups_low)} to {num(run.expected_impact.checkups_high)}) from {num(run.expected_impact.adults_reached)} adults reached. This is an assumption to plan with, not a finding.
                      </span>
                    </div>
                  )}
                  <div className="cond">
                    <i className="sw bar-cond" /> Tablet kits awaiting a coverage check, outside the budget <b>{usd(run.conditional_cents)}</b> <Tag kind="conditional" />
                    <span className="muted">
                      {" "}
                      · {count("conditional")} tracts · {num(kits)} households <Tag kind="fixture">Estimate</Tag>
                      {run.conditional_cents > run.remaining_cents ? ` · exceeds unallocated funds by ${usd(run.conditional_cents - run.remaining_cents)}` : " · would fit in unallocated funds if verified"}
                    </span>
                  </div>
                </div>
              </section>

              <section className="reach" aria-label="Who this plan reaches">
                <div>
                  <b>Who this plan reaches</b>{" "}
                  {run.equity_audit.status === "unavailable" ? (
                    <span className="muted">{run.equity_audit.reason}</span>
                  ) : (
                    <span>
                      The {run.equity_audit.tract_count} proposed tract{run.equity_audit.tract_count === 1 ? "" : "s"} against all 65 covered tracts:{" "}
                      {[...run.equity_audit.groups]
                        .sort((a, b) => Math.abs(b.delta_pp) - Math.abs(a.delta_pp))
                        .slice(0, 3)
                        .map((g, i) => (
                          <span key={g.metric} className="reach-item">
                            {i > 0 && " · "}
                            {g.label.toLowerCase()} {(g.selected_share * 100).toFixed(0)}% vs {(g.baseline_share * 100).toFixed(0)}% <b className={Math.abs(g.delta_pp) >= 10 ? "flagged" : ""}>({pts(g.delta_pp)})</b>
                          </span>
                        ))}
                    </span>
                  )}
                </div>
                <button className="btn btn-sm btn-ghost" onClick={p.onEquity}>
                  Full check →
                </button>
              </section>
              <p className="status-key">
                <StatusPill status="funded" /> your plan proposes funding it. <StatusPill status="conditional" /> a good match for tablet kits, but no money is committed until cellular coverage there is confirmed; the data has no coverage measure. <StatusPill status="deferred" /> a candidate that is not in the plan at this budget.
              </p>
            </div>
          )}

          {overrides.length > 0 && (
            <section className="banner banner-adjust" aria-label="Your adjustments">
              <div>
                <strong>
                  You adjusted {overrides.length} recommendation{overrides.length === 1 ? "" : "s"}.
                </strong>{" "}
                Each reason is carried into the proposal.
                <ul>
                  {overrides.map((o) => (
                    <li key={o.geoid}>
                      {name(o.geoid)}: {o.action === "include" ? "added" : "removed"}. &ldquo;{o.reason}&rdquo;{" "}
                      {!p.locked && (
                        <button className="link" onClick={() => undo(o.geoid)}>
                          Undo
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {prev && (
            <section className="banner banner-diff" aria-label="Change from previous run">
              <div>
                <strong>
                  Change from {prev.run_id} ({usdShort(prev.budget_cents)}
                  {prev.constraints.max_tablet_tracts !== null ? `, cap ${prev.constraints.max_tablet_tracts}` : ""}
                  {prev.constraints.ranking !== run.constraints.ranking ? `, ${RANK_LABEL[prev.constraints.ranking]}` : ""}) to {run.run_id} ({usdShort(run.budget_cents)}
                  {run.constraints.max_tablet_tracts !== null ? `, cap ${run.constraints.max_tablet_tracts}` : ""}
                  {prev.constraints.ranking !== run.constraints.ranking ? `, ${RANK_LABEL[run.constraints.ranking]}` : ""})
                </strong>
                {changed.length === 0 ? (
                  <div>No row changed status.</div>
                ) : (
                  <ul>
                    {([["funded", "deferred"], ["deferred", "funded"], ["conditional", "deferred"], ["deferred", "conditional"]] as [RowStatus, RowStatus][]).map(([a, b]) => {
                      const m = moves(a, b);
                      return m.length ? (
                        <li key={a + b}>
                          <b>{m.length}</b> moved from {label(a)} to {label(b)}: {m.map((r) => name(r.geoid)).join(", ")}
                        </li>
                      ) : null;
                    })}
                  </ul>
                )}
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => p.onStatusFilter("changed")} disabled={changed.length === 0}>
                Show changed rows
              </button>
            </section>
          )}

          <div className="chips" role="tablist" aria-label="Filter allocation rows">
            {[
              ["all", `All candidates ${run.rows.length}`],
              ["funded", `Proposed ${count("funded")}`],
              ["conditional", `Needs coverage check ${count("conditional")}`],
              ["deferred", `Deferred ${count("deferred")}`],
              ...(prev ? [["changed", `Changed ${changed.length}`]] : []),
            ].map(([k, label]) => (
              <button key={k} role="tab" aria-selected={p.statusFilter === k} className={`chip ${p.statusFilter === k ? "on" : ""}`} onClick={() => p.onStatusFilter(k)}>
                {label}
              </button>
            ))}
            <span className="muted small chips-note">{unmatched} of 65 tracts have no intervention that fits and are not candidates.</span>
          </div>

          <div className="table-wrap">
            {shown.length === 0 ? (
              <Empty title={run.rows.length === 0 ? "No candidates" : "No rows in this view"}>
                {p.statusFilter === "funded" && run.constraint_status === "no_funded_rows" ? "No project fits this budget. Increase the budget to fund at least one project." : "Choose another filter."}
              </Empty>
            ) : (
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col" className="num" title={ranking === "need" ? "Order by need: 60% predicted need, 25% units reached, 15% units per dollar." : "Order by expected additional checkups per dollar (placeholder assumptions)."}>Priority</th>
                    <th scope="col">Tract</th>
                    <th scope="col">Intervention</th>
                    <th scope="col" title="What your plan does with the suggestion. Nothing is awarded.">In your plan</th>
                    <th scope="col" className="num">Cost</th>
                    {showImpact && (
                      <>
                    <th scope="col" className="num" title="Adults in the households reached, assuming one household per location or kit.">Adults reached <Tag kind="fixture">Estimate</Tag></th>
                        <th scope="col" className="num" title="Expected additional adults with a yearly checkup, per year. A placeholder assumption with its range, not a finding.">Added checkups / yr <Tag kind="fixture">Placeholder assumptions</Tag></th>
                      </>
                    )}
                    <th scope="col" className="num" title="Predicted share of adults with a routine checkup, and how far that is from the state rate.">Predicted checkup rate <Tag kind="predicted" /></th>
                    <th scope="col">Your call</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const e = byId.get(r.geoid);
                    const was = before.get(key(r));
                    const moved = prev && was && was !== r.status;
                    return [
                      <tr key={`${run.run_id}:${key(r)}`} className={`${r.geoid === p.selected ? "sel" : ""} row-${r.status} ${moved ? "moved" : ""}`} onClick={() => p.onSelect(r.geoid)}>
                        <td className="num">{r.rank}</td>
                        <td>
                          <button className="rowbtn" onClick={(ev) => { ev.stopPropagation(); p.onOpenTract(r.geoid); }} title="Open in Discover">
                            {e?.inputs.tract_label ?? r.geoid}
                          </button>{" "}
                          <span className="muted small">{e?.inputs.county_name}</span>
                        </td>
                        <td>
                          <span className={`dot dot-${r.intervention}`} />
                          {INTERVENTION_LABELS[r.intervention]}
                          <span className="sub">
                            {num(r.units)} {r.intervention === "tablet_kit" ? "kits" : "locations"}
                          </span>
                        </td>
                        <td>
                          <StatusPill status={r.status} />
                          {r.override && <span className="yours">{r.override.action === "include" ? "added by you" : "removed by you"}</span>}
                          {moved && <span className="was">was {label(was)}</span>}
                          {(r.status === "deferred" || r.override) && (
                            <span className="why" title={r.reason}>
                              {r.reason}
                            </span>
                          )}
                        </td>
                        <td className={`num ${r.status !== "funded" ? "muted" : ""}`}>{usd(r.cost_cents)}</td>
                        {showImpact && (
                          <>
                        <td className="num">{num(r.impact.adults_reached)}</td>
                            <td className="num">
                              {r.impact.expected_checkups_mid.toFixed(1)} <span className="vs">{r.impact.expected_checkups_low.toFixed(0)}–{r.impact.expected_checkups_high.toFixed(0)}</span>
                            </td>
                          </>
                        )}
                        <td className="num">{e ? (<>{checkupRate(e.inputs.state_checkup_benchmark_pct, e.predicted_gap_pp)} <span className={`vs ${isBelow(e.predicted_gap_pp) ? "up" : ""}`}>{vsState(e.predicted_gap_pp)}</span></>) : "—"}</td>
                        <td onClick={(ev) => ev.stopPropagation()}>
                          {p.locked ? (
                            <span className="muted">Frozen</span>
                          ) : r.override ? (
                            <button className="btn btn-sm btn-ghost" onClick={() => undo(r.geoid)}>
                              Undo
                            </button>
                          ) : r.status === "deferred" ? (
                            <button className="btn btn-sm" onClick={() => startEdit(r.geoid, "include")} aria-label={`Add ${e?.inputs.tract_label ?? r.geoid} to the plan`}>
                              Add
                            </button>
                          ) : (
                            <button className="btn btn-sm" onClick={() => startEdit(r.geoid, "exclude")} aria-label={`Remove ${e?.inputs.tract_label ?? r.geoid} from the plan`}>
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>,
                      editing?.geoid === r.geoid ? (
                        <tr key={`edit:${key(r)}`} className="edit-row">
                          <td colSpan={showImpact ? 9 : 7}>
                            <form
                              onSubmit={(ev) => {
                                ev.preventDefault();
                                applyEdit();
                              }}
                            >
                              <label htmlFor="override-reason">
                                <b>
                                  {editing.action === "include" ? "Add" : "Remove"} {e?.inputs.tract_label}, {e?.inputs.county_name}.
                                </b>{" "}
                                Why? The board will read this.
                              </label>
                              <input id="override-reason" autoFocus value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder={editing.action === "include" ? "For example: county has matching funds committed" : "For example: provider already building here under another grant"} />
                              <button className="btn btn-sm btn-primary" disabled={reason.trim().length < 3 || p.calculating}>
                                {editing.action === "include" ? "Add to plan" : "Remove from plan"}
                              </button>
                              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(null)}>
                                Cancel
                              </button>
                            </form>
                          </td>
                        </tr>
                      ) : null,
                    ];
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
