"use client";

import { useEffect, useState } from "react";
import { api, type Methodology } from "@/lib/api";
import { FEATURE_LABELS } from "@/lib/format";
import { Tag } from "./ui";

export default function MethodDrawer(p: { onClose: () => void; failNext: boolean; onFailNext: (v: boolean) => void }) {
  const [m, setM] = useState<Methodology | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api.getMethodology().then(setM, (e) => setErr(e.message));
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && p.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p]);

  const res = m?.model.residuals ?? [];
  const all = res.flatMap((r) => [r.observed, r.loo_predicted]);
  const lo = Math.floor(Math.min(...all, -1));
  const hi = Math.ceil(Math.max(...all, 1));
  const S = 220;
  const sc = (v: number) => 24 + ((v - lo) / (hi - lo)) * (S - 36);

  return (
    <div className="drawer-scrim" onClick={p.onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Methodology and sources" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Methodology and sources</h2>
          <button className="btn btn-sm btn-ghost" onClick={p.onClose}>
            Close
          </button>
        </header>
        {err && <p className="err">{err}</p>}
        {!m && !err && <div className="skeleton" style={{ height: 300 }} />}
        {m && (
          <>
            <section>
              <h3>How to read the source dots</h3>
              <ul className="labels">
                <li><Tag kind="observed" /> <b>Measured.</b> From a survey or registry.</li>
                <li><Tag kind="modeled" /> <b>Modeled.</b> Broadband availability estimated from FCC location tiers.</li>
                <li><Tag kind="predicted" /> <b>Predicted.</b> Output of the prediction model below.</li>
                <li><Tag kind="fixture" /> <b>Placeholder.</b> A rule, cost or estimate awaiting confirmation.</li>
                <li><Tag kind="conditional" /> <b>Conditional.</b> Waits on a verification. No funds committed.</li>
                <li><Tag kind="simulated" /> <b>Simulated.</b> Example value. Nothing was measured.</li>
              </ul>
            </section>

            <section>
              <h3>
                How accurate is the prediction? <Tag kind="fixture" word>Placeholder model</Tag>
              </h3>
              <p>
                {m.model.kind}, fitted on {m.model.n} tracts to predict <code>{m.model.target}</code>, the gap between the state checkup rate and the tract rate. It stands in for the BigQuery ML model until the data owner publishes one.
              </p>
              <div className="metrics-row">
                <div>
                  <b>{m.model.loo_mae_pp} pts</b>
                  <span>Leave-one-out mean absolute error</span>
                </div>
                <div>
                  <b>{m.model.baseline_mae_pp} pts</b>
                  <span>Error from predicting the sample average</span>
                </div>
                <div>
                  <b>{m.model.loo_r2}</b>
                  <span>Leave-one-out R² (in-sample {m.model.in_sample_r2})</span>
                </div>
              </div>
              <p className="callout">The model is barely better than predicting the average for every tract. Read the ranking as provisional and the drivers as associations, not causes.</p>
              <svg viewBox={`0 0 ${S} ${S}`} className="scatter" role="img" aria-label="Observed gap against leave-one-out predicted gap for 65 tracts">
                <line x1={sc(lo)} y1={S - sc(lo)} x2={sc(hi)} y2={S - sc(hi)} className="diag" />
                <line x1={24} y1={S - 12} x2={S - 12} y2={S - 12} className="axis" />
                <line x1={24} y1={12} x2={24} y2={S - 12} className="axis" />
                {res.map((r) => (
                  <circle key={r.geoid} cx={sc(r.loo_predicted)} cy={S - sc(r.observed)} r="2.6" />
                ))}
                <text x={S / 2} y={S - 1} textAnchor="middle">Predicted gap to state rate, pts</text>
                <text x={9} y={S / 2} textAnchor="middle" transform={`rotate(-90 9 ${S / 2})`}>Measured gap, pts</text>
                <text x={26} y={S - 15}>{lo}</text>
                <text x={S - 14} y={S - 15} textAnchor="end">{hi}</text>
              </svg>
              <p className="muted small">Each dot is a tract. Dots on the diagonal would be perfect predictions.</p>
              <details>
                <summary>Features and coefficients</summary>
                <table className="data">
                  <tbody>
                    {Object.entries(m.model.coefficients).map(([k, v]) => (
                      <tr key={k}>
                        <th scope="row">{FEATURE_LABELS[k] ?? k}</th>
                        <td className="num">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="muted small">Audit demographics (race and ethnicity shares) are excluded from the features and from the ranking.</p>
              </details>
            </section>

            <section>
              <h3>
                Match rules and costs <Tag kind="fixture" />
              </h3>
              <table className="data">
                <tbody>
                  {[...Object.entries(m.rules), ...Object.entries(m.costs)].map(([k, v], i) => (
                    <tr key={k + i}>
                      <th scope="row">{k.replace(/_/g, " ")}</th>
                      <td className="num">{String(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small">Money is in cents. Projects are funded whole in score order; a project that does not fit is deferred and smaller ones are still considered.</p>
            </section>

            <section>
              <h3>
                Impact assumptions <Tag kind="fixture" word>Placeholder</Tag>
              </h3>
              <p>
                &ldquo;Impact per dollar&rdquo; and every &ldquo;added checkups&rdquo; figure use the assumptions below. None of them is estimated from the data: one snapshot of 65 tracts cannot show what happens when a household is connected. Replace them with published evidence or the grants office&apos;s own figures.
              </p>
              <table className="data">
                <tbody>
                  <tr>
                    <th scope="row">Wireline: share of reached adults without a checkup who would get one</th>
                    <td className="num">
                      {m.impact.wireline_conversion.mid * 100}% (range {m.impact.wireline_conversion.low * 100}–{m.impact.wireline_conversion.high * 100}%)
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Tablet kit: the same, if cellular coverage is adequate</th>
                    <td className="num">
                      {m.impact.tablet_conversion.mid * 100}% (range {m.impact.tablet_conversion.low * 100}–{m.impact.tablet_conversion.high * 100}%)
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Households per connected location or kit</th>
                    <td className="num">1</td>
                  </tr>
                  <tr>
                    <th scope="row">Weight for clinic distance</th>
                    <td className="num">{m.impact.distance_multiplier.map((d) => `${d.under_km === null ? "further" : `under ${d.under_km} km`} ×${d.factor}`).join(", ")}</td>
                  </tr>
                </tbody>
              </table>
              <p className="muted small">
                Added checkups = adults reached × predicted share without a yearly checkup × the share above × the distance weight. The stand-in model gives no support for the tablet figure: in it, more households without a device goes with a slightly higher checkup rate.
              </p>
            </section>

            <section>
              <h3>Sources</h3>
              <ul className="sources">
                {m.sources.map((s) => (
                  <li key={s.id}>
                    <b>{s.label}</b>
                    <div className="muted small">{s.source}</div>
                  </li>
                ))}
                <li>
                  <b>State and county outlines</b>
                  <div className="muted small">US Census Bureau cartographic boundary file cb_2023_us_county_500k</div>
                </li>
              </ul>
              <p className="muted small">Snapshot {m.snapshot_id}. Distances are straight-line from each tract&apos;s reference point.</p>
            </section>

            <section>
              <h3>Fixture controls</h3>
              <label>
                <input type="checkbox" checked={p.failNext} onChange={(e) => p.onFailNext(e.target.checked)} /> Fail the next recalculation once (to show the failed state)
              </label>
            </section>
          </>
        )}
      </aside>
    </div>
  );
}
