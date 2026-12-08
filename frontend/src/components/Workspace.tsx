"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiFailure, api, newKey, streamAtlas } from "@/lib/api";
import { contrastingPair } from "@/lib/contrast";
import { checkupRate, num, usd, usdShort, vsState } from "@/lib/format";
import type { LayerId } from "@/lib/layers";
import type { AllocationRun, EquityAudit, Evaluation, EvidenceRow, Override, Proposal, RankingMode, Scenario, UiHint } from "@/lib/types";
import Allocate, { type RunError } from "./Allocate";
import Assistant, { type ChatMsg } from "./Assistant";
import Discover, { NO_FILTERS, type DiscoverFilters } from "./Discover";
import Equity from "./Equity";
import Evaluate, { type EvalView } from "./Evaluate";
import MethodDrawer from "./MethodDrawer";
import ProposalView from "./ProposalView";
import { Metric, SourceKey } from "./ui";

type Phase = "plan" | "evaluate";
type PlanView = "discover" | "allocate" | "equity" | "proposal";

/** Steps are named for what the planner does in them. The view keys keep the contract's names. */
const PLAN_TABS: [PlanView, string][] = [
  ["discover", "Understand the need"],
  ["allocate", "Build the plan"],
  ["equity", "Check who it reaches"],
  ["proposal", "Write it up"],
];
const VIEW_NAMES: Record<string, string> = { discover: "Understand the need", allocate: "Build the plan", equity: "Check who it reaches", proposal: "Write it up", performance: "Evaluate" };
const EVAL_TABS: [EvalView, string][] = [
  ["performance", "Performance"],
  ["healthcare", "Healthcare Outcomes"],
  ["equity", "Equity Outcomes"],
  ["recommendations", "Recommendations"],
];
const SPECIALIST: Record<string, string> = {
  evidence: "Checking tract evidence",
  allocation: "Recalculating the allocation",
  equity: "Reading the equity audit",
  proposal: "Preparing the proposal",
  evaluation: "Reading the evaluation plan",
  atlas: "Thinking",
};
const START_BUDGET = 200_000_000;

/** One sentence per view on what it answers, and where to go next. */
const GUIDE: Record<string, { step: string; ask: string; how: string; next?: [string, string] }> = {
  "plan:discover": { step: "Step 1 of 4", ask: "Where is the need, and what is in the way?", how: "Pick a tract on the map or in the table to see why its checkup rate is low and which intervention fits. Nothing is decided here.", next: ["Build the plan", "plan:allocate"] },
  "plan:allocate": { step: "Step 2 of 4", ask: "What should the budget fund?", how: "Set the budget and the tool recommends a plan. Add or remove tracts to make it yours; each change needs a reason.", next: ["Check who it reaches", "plan:equity"] },
  "plan:equity": { step: "Step 3 of 4", ask: "Who lives in the tracts this run would fund?", how: "Compare them with all 65 covered tracts before you write it up.", next: ["Write it up", "plan:proposal"] },
  "plan:proposal": { step: "Step 4 of 4", ask: "Is this ready for the board?", how: "Draft the memo from this run and check its citations. Approving freezes it and opens Evaluate." },
  "evaluate:performance": { step: "After approval", ask: "Was it delivered, and are households using it?", how: "Compare what was reported with the frozen targets.", next: ["Healthcare outcomes", "evaluate:healthcare"] },
  "evaluate:healthcare": { step: "After approval", ask: "Did healthcare access change?", how: "Outcomes stay pending until follow-up data exists.", next: ["Equity outcomes", "evaluate:equity"] },
  "evaluate:equity": { step: "After approval", ask: "Who is the investment reaching?", how: "Activation by group, with the comparisons the data cannot support marked as unavailable.", next: ["Recommendations", "evaluate:recommendations"] },
  "evaluate:recommendations": { step: "After approval", ask: "What should change next time?", how: "Follow-ups from the results, and a way to start a revised scenario." },
};

export default function Workspace() {
  const [phase, setPhase] = useState<Phase>("plan");
  const [planView, setPlanView] = useState<PlanView>("discover");
  const [evalView, setEvalView] = useState<EvalView>("performance");
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [run, setRun] = useState<AllocationRun | null>(null);
  const [prev, setPrev] = useState<AllocationRun | null>(null);
  const [evidence, setEvidence] = useState<EvidenceRow[] | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [runError, setRunError] = useState<RunError | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [compare, setCompare] = useState<string | null>(null);
  const [filters, setFilters] = useState<DiscoverFilters>(NO_FILTERS);
  const [layer, setLayer] = useState<LayerId>("predicted_gap");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cohort, setCohort] = useState<EquityAudit["cohort"]>("funded");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [failNext, setFailNext] = useState(false);
  const [adjust, setAdjust] = useState<{ geoid: string; n: number } | null>(null);
  const msgId = useRef(0);
  const retryKey = useRef<{ sig: string; key: string } | null>(null);
  const booted = useRef(false);

  const locked = !!proposal?.approval_event_id && proposal.run_id === run?.run_id;

  // Opening the workspace does not calculate a plan: setting the budget is the planner's first decision.
  const open = useCallback(async (sourceEvaluationId: string | null, budgetCents: number) => {
    setBootError(null);
    try {
      const s = await api.createScenario({ state_code: "MS", county_fips: [], budget_cents: budgetCents, source_evaluation_id: sourceEvaluationId });
      setScenario(s);
      setRun(null);
      setPrev(null);
      setProposal(null);
      setEvidence((await api.getScenarioEvidence(s.scenario_id)).rows);
    } catch (e) {
      setBootError(e instanceof Error ? e.message : "The workspace could not be opened.");
    }
  }, []);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void open(null, START_BUDGET);
  }, [open]);

  const adoptRun = useCallback((next: AllocationRun) => {
    setRun((cur) => {
      if (cur && cur.run_id !== next.run_id) setPrev(cur);
      return next;
    });
    setRunError(null);
    setStatusFilter("all");
  }, []);

  const recalculate = useCallback(
    async (budgetCents: number, cap: number | null, overrides: Override[] = run?.constraints.overrides ?? [], ranking: RankingMode = run?.constraints.ranking ?? "need") => {
      if (!scenario || calculating) return;
      // A retry of the same edit reuses its key, so one edit produces one run.
      const sig = `${run?.run_id}:${budgetCents}:${cap}:${ranking}:${JSON.stringify(overrides)}`;
      const key = retryKey.current?.sig === sig ? retryKey.current.key : newKey();
      retryKey.current = { sig, key };
      setCalculating(true);
      setRunError(null);
      try {
        adoptRun(await api.createRun(scenario.scenario_id, { budget_cents: budgetCents, base_run_id: run?.run_id ?? null, constraints: { max_tablet_tracts: cap, overrides, ranking } }, key));
        retryKey.current = null;
        setFailNext(false);
      } catch (e) {
        const f = e instanceof ApiFailure ? e : null;
        if (f?.retryable) retryKey.current = { sig, key: newKey() };
        setFailNext(false);
        setRunError({ message: f?.message ?? "Unexpected error.", retryable: f?.retryable ?? false, budget_cents: budgetCents, cap, overrides, ranking });
      } finally {
        setCalculating(false);
      }
    },
    [scenario, run, calculating, adoptRun],
  );

  const contrast = useCallback(() => {
    if (!evidence) return;
    const best = contrastingPair(evidence);
    if (!best) return;
    setFilters(NO_FILTERS);
    setSelected(best[0].census_tract_geoid);
    setCompare(best[1].census_tract_geoid);
    setPhase("plan");
    setPlanView("discover");
  }, [evidence]);

  const applyHint = useCallback((h: UiHint) => {
    if (h.open === "methodology") setMethodOpen(true);
    if (h.phase) setPhase(h.phase);
    if (h.view) {
      if (h.phase === "evaluate") setEvalView(h.view as EvalView);
      else {
        setPhase("plan");
        setPlanView(h.view as PlanView);
      }
    }
    if (h.layer) setLayer(h.layer as LayerId);
    if (h.filter?.barrier) setFilters({ ...NO_FILTERS, barrier: h.filter.barrier });
    if (h.filter?.status) setStatusFilter(h.filter.status);
    if (h.select_geoid) {
      setFilters(NO_FILTERS);
      setSelected(h.select_geoid);
      setCompare(h.compare_geoid ?? null);
    }
  }, []);

  const hintLabel = (h: UiHint) =>
    h.open ? "Open methodology" : h.phase === "evaluate" ? "Open Evaluate" : h.view ? `Open ${VIEW_NAMES[h.view] ?? h.view}` : "Show in workspace";

  const ask = useCallback(
    async (text: string) => {
      if (!scenario || chatBusy) return;
      setAssistantOpen(true);
      const uid = ++msgId.current;
      const aid = ++msgId.current;
      setMsgs((m) => [...m, { id: uid, role: "user", text }, { id: aid, role: "atlas", text: "", status: "Sending…" }]);
      const patch = (p: Partial<ChatMsg> | ((m: ChatMsg) => Partial<ChatMsg>)) =>
        setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, ...(typeof p === "function" ? p(x) : p) } : x)));
      setChatBusy(true);
      try {
        for await (const ev of streamAtlas(scenario.session_id, { text, scenario_id: scenario.scenario_id, base_run_id: run?.run_id ?? null, selected_geoid: selected })) {
          if (ev.event === "specialist_started") patch({ status: `${SPECIALIST[ev.data.specialist] ?? "Working"}…` });
          else if (ev.event === "answer_delta") patch((x) => ({ text: x.text + ev.data.text }));
          else if (ev.event === "run_saved") {
            // The stream only names the saved run; the rows and totals come from the run resource.
            if (ev.data.scenario_id === scenario.scenario_id) adoptRun(await api.getRun(ev.data.run_id));
          } else if (ev.event === "completed") {
            const h = ev.data.ui_hint;
            if (ev.data.proposal_id) setProposal(await api.getProposal(ev.data.proposal_id));
            patch({ status: undefined, ...(h ? { hintLabel: hintLabel(h), onHint: () => applyHint(h) } : {}) });
            if (h) applyHint(h);
          } else if (ev.event === "failed") {
            patch({ status: undefined, error: true, text: `${ev.data.message}${ev.data.retryable ? " You can try again." : ""}` });
          }
        }
      } catch (e) {
        patch({ status: undefined, error: true, text: e instanceof Error ? e.message : "Atlas could not be reached." });
      } finally {
        setChatBusy(false);
      }
    },
    [scenario, run, selected, chatBusy, adoptRun, applyHint],
  );

  const draft = useCallback(async () => {
    if (!run) return;
    setDrafting(true);
    setProposalError(null);
    try {
      setProposal(await api.createProposal(run.run_id));
    } catch (e) {
      setProposalError(e instanceof Error ? e.message : "The draft could not be created.");
    } finally {
      setDrafting(false);
    }
  }, [run]);

  const approve = useCallback(async () => {
    if (!proposal) return;
    setApproving(true);
    setProposalError(null);
    try {
      const a = await api.approve(proposal);
      setProposal(await api.getProposal(proposal.proposal_id));
      setEvaluation(await api.getEvaluation(a.approval_event_id));
      setPhase("evaluate");
      setEvalView("performance");
    } catch (e) {
      setProposalError(e instanceof Error ? e.message : "The approval could not be recorded.");
    } finally {
      setApproving(false);
    }
  }, [proposal]);

  const revise = useCallback(async () => {
    if (!evaluation || !run) return;
    await open(evaluation.evaluation_id, run.budget_cents);
    setPhase("plan");
    setPlanView("allocate");
  }, [evaluation, run, open]);

  const selRow = useMemo(() => evidence?.find((e) => e.census_tract_geoid === selected) ?? null, [evidence, selected]);

  const suggestions = useMemo(() => {
    if (phase === "evaluate") return ["How will we evaluate whether the investment was successful?", "How accurate is our predictive model?"];
    if (planView === "discover") {
      return selRow
        ? ["Explain why this tract has this recommendation", "Compare two tracts with similar need and different barriers", "Which communities are near historical closures?"]
        : ["Where should I invest $2 million to improve digital healthcare access?", "Which communities have the greatest healthcare needs?", "Where is broadband infrastructure the main barrier?", "Where would tablet kits be ineffective?"];
    }
    if (planView === "allocate" && !run) return ["Where should I invest $2 million to improve digital healthcare access?", "How accurate is our predictive model?"];
    if (planView === "allocate") {
      const b = run?.budget_cents;
      return [
        b === 140_000_000 ? "What happens if the budget goes back to $2 million?" : "What happens if the budget falls to $1.4 million?",
        run?.constraints.max_tablet_tracts == null ? "Cap tablet kits at 15 census tracts" : "Remove the cap on tablet kits",
        run?.constraints.ranking === "impact" ? "Rank by need first" : "Rank by impact per dollar",
      ];
    }
    if (planView === "equity") return ["Who lives in prioritized communities?", "How does the allocation compare with the covered baseline?"];
    return ["Draft the proposal for this run", "How can we defend the recommendation to leadership?", "How will we evaluate whether the investment was successful?"];
  }, [phase, planView, selRow, run]);

  const context = [
    scenario ? `${scenario.scenario_id}` : "Opening scenario",
    run ? `${run.run_id} · ${usdShort(run.budget_cents)}${run.constraints.max_tablet_tracts !== null ? ` · cap ${run.constraints.max_tablet_tracts}` : ""}` : null,
    selRow ? `${selRow.inputs.tract_label}, ${selRow.inputs.county_name}` : "no tract selected",
  ]
    .filter(Boolean)
    .join(" · ");

  const guide = GUIDE[`${phase}:${phase === "plan" ? planView : evalView}`];
  const go = (target: string) => {
    const [ph, view] = target.split(":");
    setPhase(ph as Phase);
    if (ph === "plan") setPlanView(view as PlanView);
    else setEvalView(view as EvalView);
    document.querySelector(".main")?.scrollTo({ top: 0 });
  };
  const count = (s: string) => run?.rows.filter((r) => r.status === s).length ?? 0;
  const posGap = evidence?.filter((e) => e.predicted_gap_pp > 0).length;
  const top = evidence?.[0];

  const metrics =
    phase === "evaluate" ? null : planView === "discover" ? (
      <>
        <Metric label="Covered tracts" value="65" sub="6 of 82 Mississippi counties" />
        <Metric label="Below state rate" tag="predicted" value={posGap ?? "…"} sub="tracts predicted under the state checkup rate" />
        <Metric label="Lowest checkup rate" tag="predicted" value={top ? checkupRate(top.inputs.state_checkup_benchmark_pct, top.predicted_gap_pp) : "…"} sub={top ? `${top.inputs.tract_label}, ${top.inputs.county_name} · ${vsState(top.predicted_gap_pp)}` : ""} />
        <Metric label="Missing broadband" tag="modeled" value={evidence?.filter((e) => e.recommendation === "wireline_subsidy").length ?? "…"} sub="wireline subsidy candidates" />
        <Metric label="Missing devices" tag="observed" value={evidence?.filter((e) => e.recommendation === "tablet_kit").length ?? "…"} sub="tablet kit candidates, pending a coverage check" />
        <Metric label="Near closure" tag="observed" value={evidence?.filter((e) => e.near_closure).length ?? "…"} sub="tracts within 25 km" />
      </>
    ) : !run ? null : (
      <>
        <Metric label="Budget" value={run ? usd(run.budget_cents) : "…"} sub={run ? `hypothetical · ${run.run_id}` : ""} />
        <Metric label="Proposed" tag="fixture" value={run ? usd(run.proposed_cents) : "…"} sub={`${count("funded")} wireline projects proposed`} />
        <Metric label="Unallocated" value={run ? usd(run.remaining_cents) : "…"} sub={run ? `${((run.remaining_cents / Math.max(run.budget_cents, 1)) * 100).toFixed(1)}% of budget` : ""} />
        <Metric label="Need coverage check" tag="conditional" value={count("conditional")} sub={run ? `tablet tracts · ${usd(run.conditional_cents)} if verified` : ""} />
        <Metric label="Deferred" value={count("deferred")} sub="candidates that did not fit this run" />
        <Metric label="Added checkups" tag="fixture" value={run ? `~${num(run.expected_impact.checkups_mid)}` : "…"} sub={run ? `per year · range ${run.expected_impact.checkups_low}–${run.expected_impact.checkups_high}` : ""} />
      </>
    );

  return (
    <div className={`app ${assistantOpen ? "" : "assistant-closed"}`}>
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="18" height="18">
              <path d="M10 1.5c-3.6 0-6.5 2.8-6.5 6.3 0 4.6 6.5 10.7 6.5 10.7s6.5-6.1 6.5-10.7c0-3.5-2.9-6.3-6.5-6.3z" fill="#0b5f59" />
              <path d="M10 4.6v6.4M6.8 7.8h6.4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </span>
          CareAtlas
        </div>
        <nav className="primary" aria-label="Primary">
          <button className={phase === "plan" ? "on" : ""} aria-current={phase === "plan" ? "page" : undefined} onClick={() => setPhase("plan")}>
            Plan
          </button>
          <button className={phase === "evaluate" ? "on" : ""} aria-current={phase === "evaluate" ? "page" : undefined} onClick={() => setPhase("evaluate")}>
            Evaluate
          </button>
        </nav>
        <div className="ctx">
          <span className="keep" title="Budget of the saved run (hypothetical)">
            <i>Budget</i> <b>{run ? usd(run.budget_cents) : "not set yet"}</b>
            {locked ? " · frozen" : ""}
          </span>
          <span className="keep" title="Scenario and saved run">
            <i>Scenario</i>{" "}
            <span className="mono">
              {scenario?.scenario_id ?? "…"} · {run?.run_id ?? "no plan yet"}
            </span>
            {scenario?.source_evaluation_id ? ` · revises ${scenario.source_evaluation_id}` : ""}
          </span>
          <span className="keep" title="Geographic scope: 65 census tracts in six Mississippi counties">
            <i>Scope</i> Mississippi · 6 counties · 65 tracts
          </span>
          <span title="Program context">
            <i>Program</i> Digital healthcare access grant
          </span>
        </div>
        <div className="top-end">
          <span className="tag tag-fixture" title="All numbers come from typed fixtures behind the v1 contract. No live model or agent is connected.">
            Fixture data
          </span>
          <button className="btn btn-sm btn-ghost" onClick={() => setMethodOpen(true)}>
            Methodology
          </button>
          <button className="btn btn-sm" onClick={() => setAssistantOpen((v) => !v)} aria-expanded={assistantOpen}>
            {assistantOpen ? "Hide Atlas" : "Ask Atlas"}
          </button>
        </div>
      </header>

      <div className="subnav" role="tablist" aria-label={phase === "plan" ? "Plan views" : "Evaluate views"}>
        {phase === "plan"
          ? PLAN_TABS.map(([k, label], i) => (
              <button key={k} role="tab" aria-selected={planView === k} className={planView === k ? "on" : ""} onClick={() => setPlanView(k)}>
                <span className="step">{i + 1}</span>
                {label}
              </button>
            ))
          : EVAL_TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={evalView === k} className={evalView === k ? "on" : ""} onClick={() => setEvalView(k)}>
                {label}
              </button>
            ))}
      </div>

      <main className="main">
        {bootError ? (
          <div className="banner banner-error" role="alert">
            <div>
              <strong>The workspace could not be opened.</strong> {bootError}
            </div>
            <button className="btn btn-sm" onClick={() => open(null, START_BUDGET)}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="guide">
              <span className="guide-step">{guide.step}</span>
              <p>
                <b>{guide.ask}</b> {guide.how}
              </p>
              {guide.next && (
                <button className="btn btn-sm" onClick={() => go(guide.next![1])}>
                  Next: {guide.next[0]} →
                </button>
              )}
            </div>
            {metrics && <div className="metrics">{metrics}</div>}
            {phase === "plan" && planView === "discover" && (
              <Discover
                rows={evidence}
                run={run}
                filters={filters}
                onFilters={setFilters}
                layer={layer}
                onLayer={setLayer}
                selected={selected}
                compare={compare}
                onSelect={(g) => {
                  setSelected(g);
                  if (g === compare) setCompare(null);
                }}
                onCompare={setCompare}
                onContrast={contrast}
                onAsk={ask}
                onEvidence={() => setMethodOpen(true)}
                onPlan={(g) => {
                  setSelected(g);
                  // Only open the add/remove form when a plan already exists to adjust.
                  if (run) setAdjust((a) => ({ geoid: g, n: (a?.n ?? 0) + 1 }));
                  setPlanView("allocate");
                }}
              />
            )}
            {phase === "plan" && planView === "allocate" && (
              <Allocate
                run={run}
                prev={prev}
                evidence={evidence}
                calculating={calculating}
                error={runError}
                locked={locked}
                selected={selected}
                statusFilter={statusFilter}
                onStatusFilter={setStatusFilter}
                onSelect={setSelected}
                onRecalculate={recalculate}
                onDismissError={() => setRunError(null)}
                adjust={adjust}
                defaultBudgetCents={scenario?.budget_cents ?? START_BUDGET}
                onEquity={() => setPlanView("equity")}
                onOpenTract={(g) => {
                  setSelected(g);
                  setCompare(null);
                  setFilters(NO_FILTERS);
                  setPlanView("discover");
                }}
              />
            )}
            {phase === "plan" && planView === "equity" && <Equity run={run} cohort={cohort} onCohort={setCohort} onAllocate={() => setPlanView("allocate")} />}
            {phase === "plan" && planView === "proposal" && (
              <ProposalView
                run={run}
                proposal={proposal}
                drafting={drafting}
                approving={approving}
                error={proposalError}
                onDraft={draft}
                onPlan={() => setPlanView("allocate")}
                onApprove={approve}
                onEvaluate={() => setPhase("evaluate")}
                onMethod={() => setMethodOpen(true)}
              />
            )}
            {phase === "evaluate" && (
              <Evaluate
                view={evalView}
                evaluation={evaluation}
                loading={false}
                onProposal={() => {
                  setPhase("plan");
                  setPlanView("proposal");
                }}
                onRevise={revise}
              />
            )}
            {guide.next && (
              <div className="guide-foot">
                <button className="btn btn-primary" onClick={() => go(guide.next![1])}>
                  Next: {guide.next[0]} →
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <SourceKey />

      {assistantOpen && <Assistant msgs={msgs} busy={chatBusy} context={context} suggestions={suggestions} onSend={ask} onClose={() => setAssistantOpen(false)} />}
      {methodOpen && (
        <MethodDrawer
          onClose={() => setMethodOpen(false)}
          failNext={failNext}
          onFailNext={(v) => {
            setFailNext(v);
            void api.setFailNextRun(v);
          }}
        />
      )}
    </div>
  );
}
