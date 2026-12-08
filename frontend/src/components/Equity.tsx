"use client";

import { num, pts, usdShort } from "@/lib/format";
import type { AllocationRun, EquityAudit } from "@/lib/types";
import { Empty, Tag } from "./ui";

const COHORTS: [EquityAudit["cohort"], string][] = [
  ["funded", "Proposed tracts"],
  ["conditional", "Tracts needing a coverage check"],
  ["funded_and_conditional", "Both together"],
];

export default function Equity(p: { run: AllocationRun | null; cohort: EquityAudit["cohort"]; onCohort: (c: EquityAudit["cohort"]) => void; onAllocate: () => void }) {
  if (!p.run) {
    return (
      <Empty title="There is no plan to check yet">
        <p>This step compares the tracts in your plan with all 65 covered tracts. Build a plan first.</p>
        <button className="btn btn-primary" onClick={p.onAllocate}>
          Build the plan
        </button>
      </Empty>
    );
  }
  const a = p.run.equity_audits[p.cohort];
  const max = Math.max(...a.groups.map((g) => Math.max(g.selected_share, g.baseline_share)), 0.01);
  return (
    <div className="equity">
      <div className="section-head">
        <div>
          <h2>Who lives in the prioritized tracts</h2>
          <p className="muted">
            A review of {p.run.run_id} ({usdShort(p.run.budget_cents)}) after it was calculated. These measures are not used to predict need or rank tracts.
          </p>
        </div>
        <div className="seg" role="tablist" aria-label="Cohort">
          {COHORTS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={p.cohort === k} className={p.cohort === k ? "on" : ""} onClick={() => p.onCohort(k)}>
              {label} ({p.run!.equity_audits[k].tract_count})
            </button>
          ))}
        </div>
      </div>

      {a.status === "unavailable" ? (
        <Empty title="Equity comparison unavailable">
          <p>{a.reason}</p>
          <button className="btn btn-sm" onClick={p.onAllocate}>
            Go to Build the plan
          </button>
        </Empty>
      ) : (
        <>
          <div className="cohorts">
            <div>
              <span className="sw sw-sel" /> <b>Selected cohort:</b> {COHORTS.find((c) => c[0] === p.cohort)![1].toLowerCase()}, {a.tract_count} tract{a.tract_count === 1 ? "" : "s"}
            </div>
            <div>
              <span className="sw sw-base" /> <b>Baseline:</b> {a.comparison_scope}
            </div>
          </div>
          <div className="table-wrap">
            <table className="data equity-table">
              <thead>
                <tr>
                  <th scope="col">Measure <Tag kind="observed" /></th>
                  <th scope="col" className="num">Selected</th>
                  <th scope="col" className="num">Baseline</th>
                  <th scope="col">Comparison</th>
                  <th scope="col" className="num">Difference</th>
                  <th scope="col" className="num">Selected denominator</th>
                  <th scope="col" className="num">Baseline denominator</th>
                </tr>
              </thead>
              <tbody>
                {a.groups.map((g) => (
                  <tr key={g.metric}>
                    <th scope="row">{g.label}</th>
                    <td className="num">{(g.selected_share * 100).toFixed(1)}%</td>
                    <td className="num">{(g.baseline_share * 100).toFixed(1)}%</td>
                    <td>
                      <div className="pair" role="img" aria-label={`${g.label}: selected ${(g.selected_share * 100).toFixed(1)}%, baseline ${(g.baseline_share * 100).toFixed(1)}%`}>
                        <span className="pair-sel" style={{ width: `${(g.selected_share / max) * 100}%` }} />
                        <span className="pair-base" style={{ width: `${(g.baseline_share / max) * 100}%` }} />
                      </div>
                    </td>
                    <td className={`num strong ${Math.abs(g.delta_pp) >= 10 ? "flagged" : ""}`}>{pts(g.delta_pp)}</td>
                    <td className="num">
                      {num(g.selected_denominator)} <span className="muted small">{g.denominator_unit}</span>
                    </td>
                    <td className="num">{num(g.baseline_denominator)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small note">
            Differences are in percentage points between the cohort share and the baseline share. Differences of 10 points or more are marked. Race and ethnicity shares are weighted by tract population. With {a.tract_count} tract{a.tract_count === 1 ? "" : "s"} in the cohort, small changes to the allocation can move these figures a lot.
          </p>
        </>
      )}
    </div>
  );
}
