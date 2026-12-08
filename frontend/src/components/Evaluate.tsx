"use client";

import { num, pts } from "@/lib/format";
import type { Evaluation, Kpi, KpiStage } from "@/lib/types";
import { Empty, Tag } from "./ui";

export type EvalView = "performance" | "healthcare" | "equity" | "recommendations";

const STAGES: [KpiStage, string, string][] = [
  ["delivery", "Delivery", "Was the investment built or handed out?"],
  ["adoption", "Adoption", "Are households using it?"],
  ["outcome", "Outcomes", "Did healthcare access change?"],
];

const val = (v: number | null, unit: string) => (v === null ? "—" : unit.startsWith("%") ? `${v}%` : unit.startsWith("pts") ? pts(v) : num(v));

function KpiTable({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col" className="num">Baseline</th>
            <th scope="col" className="num">Target</th>
            <th scope="col" className="num">Reported</th>
            <th scope="col" className="num">Variance</th>
            <th scope="col">Unit and denominator</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {kpis.map((k) => (
            <tr key={k.id}>
              <th scope="row">
                {k.name}
                {k.note && <div className="muted small normal">{k.note}</div>}
              </th>
              <td className="num">{val(k.baseline, k.unit)}</td>
              <td className="num">{val(k.target, k.unit)}</td>
              <td className="num">
                {k.mode === "pending" ? <span className="pill pill-deferred">Pending</span> : <b>{val(k.observed, k.unit)}</b>} {k.mode === "simulated" && <Tag kind="simulated" />}
              </td>
              <td className={`num strong ${k.variance !== null && k.variance < 0 ? "flagged" : ""}`}>
                {k.variance === null ? "—" : k.variance_unit === "pp" ? pts(k.variance, 0) : `${k.variance > 0 ? "+" : k.variance < 0 ? "−" : ""}${num(Math.abs(k.variance))}`}
              </td>
              <td>
                {k.unit}
                <div className="muted small">
                  {k.numerator !== null && k.denominator !== null ? `${num(k.numerator)} of ${num(k.denominator)} ` : k.denominator !== null ? `${num(k.denominator)} ` : ""}
                  {k.denominator_label}
                </div>
              </td>
              <td className="small">{k.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Evaluate(p: { view: EvalView; evaluation: Evaluation | null; loading: boolean; onProposal: () => void; onRevise: () => void }) {
  const e = p.evaluation;
  if (p.loading) return <div className="skeleton" style={{ height: 360 }} role="status" aria-label="Loading evaluation" />;
  if (!e) {
    return (
      <Empty title="No approved proposal to evaluate">
        <p>Evaluate opens for an approved proposal. Approval freezes the proposal version, allocation run, KPI baselines and targets.</p>
        <button className="btn btn-primary" onClick={p.onProposal}>
          Go to Proposal
        </button>
      </Empty>
    );
  }
  return (
    <div className="evaluate">
      <div className="simbar" role="note">
        <Tag kind="simulated" word />
        <span>
          Every reported value on this page is an example for the demo. Nothing was measured. Approved proposal <b>{e.proposal_id} v{e.proposal_version}</b> · run <b>{e.run_id}</b> · approval <b>{e.approval_event_id}</b> · window <b>{e.reporting_window}</b>
        </span>
      </div>

      {p.view === "performance" &&
        STAGES.filter(([s]) => s !== "outcome").map(([s, title, q]) => (
          <section key={s}>
            <h2>
              {title} <span className="muted h-sub">{q}</span>
            </h2>
            <KpiTable kpis={e.kpis.filter((k) => k.stage === s)} />
          </section>
        ))}
      {p.view === "performance" && (
        <p className="callout">
          Adoption is the gap: 30 of 50 enrolled households are active, 60% against an 80% target, 20 points under target. See Recommendations for the proposed follow-up.
        </p>
      )}

      {p.view === "healthcare" && (
        <section>
          <h2>
            Outcomes <span className="muted h-sub">Did healthcare access change?</span>
          </h2>
          <KpiTable kpis={e.kpis.filter((k) => k.stage === "outcome")} />
          <p className="muted small note">
            Healthcare outcomes stay pending until compatible follow-up observations arrive. When they do, a before-and-after change will be descriptive. A causal claim needs a defensible comparison design, such as matched tracts that were not funded.
          </p>
        </section>
      )}

      {p.view === "equity" && (
        <section>
          <h2>
            Equity of reach <span className="muted h-sub">Who is the investment reaching?</span>
          </h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Comparison</th>
                  <th scope="col">Cohort and denominator</th>
                  <th scope="col" className="num">Enrolled</th>
                  <th scope="col" className="num">Active</th>
                  <th scope="col" className="num">Activation rate</th>
                </tr>
              </thead>
              <tbody>
                {e.equity_outcomes.map((o) => (
                  <tr key={o.label}>
                    <th scope="row">{o.label}</th>
                    <td className="small">{o.cohort}</td>
                    {o.status === "available" ? (
                      <>
                        <td className="num">{o.enrolled}</td>
                        <td className="num">{o.active}</td>
                        <td className="num">
                          <b>{((o.rate ?? 0) * 100).toFixed(0)}%</b> <Tag kind="simulated" />
                        </td>
                      </>
                    ) : (
                      <td colSpan={3} className="unavail">
                        <b>Unavailable.</b> {o.reason}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {p.view === "recommendations" && (
        <section>
          <h2>
            Recommendations <span className="muted h-sub">What should change before the next scenario?</span>
          </h2>
          <ol className="recs">
            {e.recommendations.map((r) => (
              <li key={r.id}>
                <b>{r.title}</b>
                <p>{r.detail}</p>
                <p className="muted small">
                  Basis: {r.basis} <Tag kind="simulated" />
                </p>
              </li>
            ))}
          </ol>
          <div className="revise">
            <div>
              <b>Start a revised planning scenario</b>
              <div className="muted small">Opens a new scenario in Plan that links back to {e.evaluation_id}. The approved proposal and its run stay frozen and readable.</div>
            </div>
            <button className="btn btn-primary" onClick={p.onRevise}>
              Start revised scenario
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
