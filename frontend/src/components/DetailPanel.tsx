"use client";

import { FEATURE_LABELS, INTERVENTION_LABELS, checkupRate, isBelow, driverEffect, num, pct, usd, vsState } from "@/lib/format";
import { cellularOnlyShare, noDeviceShare, noInternetShare, unservedShare } from "@/lib/layers";
import type { AllocationRun, EvidenceRow } from "@/lib/types";
import { SignedBar, StatusPill, Tag } from "./ui";

const VERIFY: Record<string, string> = {
  eligibility_unverified: "Grant eligibility of the locations without broadband is not verified.",
  coverage_unverified: "Cellular coverage is not verified. This dataset has no cellular coverage measure.",
  not_applicable: "No verification applies because no intervention is matched.",
};

function allocationLine(row: EvidenceRow, run: AllocationRun | null) {
  const a = run?.rows.find((r) => r.geoid === row.census_tract_geoid);
  if (!a) return null;
  return (
    <div className="alloc-line">
      <StatusPill status={a.status} /> <span>{usd(a.cost_cents)}</span>
      <span className="muted"> in {run!.run_id}</span>
      <div className="muted small">{a.reason}</div>
    </div>
  );
}

function Drivers({ row }: { row: EvidenceRow }) {
  const max = Math.max(...row.drivers.map((d) => Math.abs(d.signed_contribution_pp)), 0.5);
  return (
    <ul className="drivers">
      {row.drivers.map((d) => (
        <li key={d.feature}>
          <span>{FEATURE_LABELS[d.feature] ?? d.feature}</span>
          <SignedBar value={d.signed_contribution_pp} max={max} />
          <b className={d.signed_contribution_pp >= 0 ? "up" : "down"}>{driverEffect(d.signed_contribution_pp)}</b>
        </li>
      ))}
    </ul>
  );
}

export function TractDetail(p: {
  row: EvidenceRow;
  run: AllocationRun | null;
  onCompare: () => void;
  onAsk: (q: string) => void;
  onEvidence: () => void;
  onPlan: (g: string) => void;
}) {
  const { row } = p;
  const i = row.inputs;
  const bench = i.state_checkup_benchmark_pct !== null ? ` of ${(i.state_checkup_benchmark_pct * 100).toFixed(1)}%` : "";
  return (
    <aside className="detail" aria-label={`Details for ${i.tract_label}`}>
      <header>
        <div>
          <h2>
            {i.tract_label} <span className="muted">· {i.county_name} County</span>
          </h2>
          <div className="muted small">
            GEOID <span className="mono">{row.census_tract_geoid}</span> · {i.rural_urban_context} · {num(i.total_population)} residents · {num(i.total_households)} households
          </div>
        </div>
      </header>

      <div className="kv-hero">
        <div>
          <div className="label">
            Predicted checkup rate <Tag kind="predicted" />
          </div>
          <div className="big">{checkupRate(i.state_checkup_benchmark_pct, row.predicted_gap_pp)}</div>
          <div className={`small ${isBelow(row.predicted_gap_pp) ? "up" : "muted"}`}>{vsState(row.predicted_gap_pp, true)}{bench}</div>
          <div className="muted small">Need rank {row.need_rank} of 65</div>
        </div>
        <div>
          <div className="label">
            Measured checkup rate <Tag kind="observed" />
          </div>
          <div className="big">{checkupRate(i.state_checkup_benchmark_pct, row.observed_gap_pp)}</div>
          <div className={`small ${isBelow(row.observed_gap_pp) ? "up" : "muted"}`}>{vsState(row.observed_gap_pp, true)}</div>
          <div className="muted small">CDC survey estimate</div>
        </div>
      </div>

      <h3>
        What moves the predicted rate <span className="muted small">associations, not causes</span>
      </h3>
      <Drivers row={row} />

      <h3>Access evidence</h3>
      <dl className="kv">
        <dt>
          Broadband <Tag kind="modeled" />
        </dt>
        <dd>
          {pct(unservedShare(row))} of locations without adequate broadband ({num(i.unserved_bsl_count)} of {num(i.total_bsl_locations)}) · {i.isp_provider_count} provider{i.isp_provider_count === 1 ? "" : "s"}
        </dd>
        <dt>
          Devices <Tag kind="observed" />
        </dt>
        <dd>
          {pct(noDeviceShare(row))} no device ({num(i.hh_no_device_count)} households) · {pct(cellularOnlyShare(row))} cellular only · {pct(noInternetShare(row))} no internet
        </dd>
        <dt>
          Facilities <Tag kind="observed" />
        </dt>
        <dd>
          Safety-net clinic {i.nearest_safety_net_km} km ({i.nearest_safety_net_name}). Nearest closure {i.nearest_closure_km} km: {i.nearest_closure_name}, {i.nearest_closure_year}
          {row.near_closure ? " (within 25 km)" : ""}.
        </dd>
      </dl>

      <h3>
        Suggested intervention <Tag kind="fixture" />
      </h3>
      <div className={`reco reco-${row.recommendation}`}>
        <strong>{INTERVENTION_LABELS[row.recommendation]}</strong>
        <p>{row.rationale}</p>
        {allocationLine(row, p.run)}
      </div>

      <h3>Eligibility and verification</h3>
      <p className={`verify ${row.verification_status !== "not_applicable" ? "verify-open" : ""}`}>{VERIFY[row.verification_status]}</p>

      <div className="detail-actions">
        {row.recommendation !== "none" && (
          <button className="btn btn-sm btn-primary" onClick={() => p.onPlan(row.census_tract_geoid)}>
            {!p.run ? "Go to the plan" : p.run.rows.find((r) => r.geoid === row.census_tract_geoid)?.status === "deferred" ? "Add to plan…" : "Remove from plan…"}
          </button>
        )}
        <button className="btn btn-sm" onClick={p.onCompare}>
          Compare with another tract
        </button>
        <button className="btn btn-sm btn-ghost" onClick={p.onEvidence}>
          Sources and method
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => p.onAsk("Explain why this tract has this recommendation")}>
          Ask Atlas
        </button>
      </div>
    </aside>
  );
}

export function TractCompare(p: { a: EvidenceRow; b: EvidenceRow; run: AllocationRun | null; onClose: () => void; onSwap: () => void }) {
  const { a, b } = p;
  const cols = [a, b];
  const row = (label: React.ReactNode, f: (e: EvidenceRow) => React.ReactNode, differs?: boolean) => (
    <tr className={differs ? "differs" : ""}>
      <th scope="row">{label}</th>
      {cols.map((e) => (
        <td key={e.census_tract_geoid}>{f(e)}</td>
      ))}
    </tr>
  );
  const similar = Math.abs(a.predicted_gap_pp - b.predicted_gap_pp) <= 0.5;
  const diffReco = a.recommendation !== b.recommendation;
  const status = (e: EvidenceRow) => {
    const r = p.run?.rows.find((x) => x.geoid === e.census_tract_geoid);
    return r ? (
      <>
        <StatusPill status={r.status} /> {usd(r.cost_cents)}
      </>
    ) : (
      <span className="muted">Not in allocation</span>
    );
  };
  return (
    <aside className="detail detail-compare" aria-label="Tract comparison">
      <header>
        <h2>Compare tracts</h2>
        <div>
          <button className="btn btn-sm btn-ghost" onClick={p.onSwap}>
            Swap
          </button>
          <button className="btn btn-sm btn-ghost" onClick={p.onClose}>
            Close comparison
          </button>
        </div>
      </header>
      {diffReco && (
        <p className="callout">
          {similar ? "Similar predicted checkup rate, different barrier. " : "Different barriers. "}
          {a.inputs.tract_label} is matched to <b>{INTERVENTION_LABELS[a.recommendation].toLowerCase()}</b> and {b.inputs.tract_label} to{" "}
          <b>{INTERVENTION_LABELS[b.recommendation].toLowerCase()}</b>. The highlighted rows show the measures that drive the difference.
        </p>
      )}
      <table className="cmp">
        <thead>
          <tr>
            <td />
            {cols.map((e) => (
              <th key={e.census_tract_geoid} scope="col">
                {e.inputs.tract_label}
                <div className="muted small">
                  {e.inputs.county_name} · {e.inputs.rural_urban_context}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row(<>Predicted checkup rate <Tag kind="predicted" /></>, (e) => (<><b>{checkupRate(e.inputs.state_checkup_benchmark_pct, e.predicted_gap_pp)}</b> <span className="vs">{vsState(e.predicted_gap_pp)}</span></>))}
          {row(<>Measured checkup rate <Tag kind="observed" /></>, (e) => (<>{checkupRate(e.inputs.state_checkup_benchmark_pct, e.observed_gap_pp)} <span className="vs">{vsState(e.observed_gap_pp)}</span></>))}
          {row("Need rank", (e) => `${e.need_rank} of 65`)}
          {row(<>No broadband <Tag kind="modeled" /></>, (e) => `${pct(unservedShare(e))} (${num(e.inputs.unserved_bsl_count)})`, diffReco)}
          {row("Providers", (e) => e.inputs.isp_provider_count)}
          {row(<>No device <Tag kind="observed" /></>, (e) => `${pct(noDeviceShare(e))} (${num(e.inputs.hh_no_device_count)})`, diffReco)}
          {row("Cellular only", (e) => pct(cellularOnlyShare(e)))}
          {row("No internet", (e) => pct(noInternetShare(e)))}
          {row("Safety-net clinic", (e) => `${e.inputs.nearest_safety_net_km} km`)}
          {row("Nearest closure", (e) => `${e.inputs.nearest_closure_km} km (${e.inputs.nearest_closure_year})`)}
          {row("What drives it", (e) => (
            <ul className="mini">
              {e.drivers.map((d) => (
                <li key={d.feature}>
                  {FEATURE_LABELS[d.feature] ?? d.feature} <b className={d.signed_contribution_pp >= 0 ? "up" : "down"}>{driverEffect(d.signed_contribution_pp)}</b>
                </li>
              ))}
            </ul>
          ))}
          {row(<>Suggested <Tag kind="fixture" /></>, (e) => <b>{INTERVENTION_LABELS[e.recommendation]}</b>, diffReco)}
          {row("Verification", (e) => (e.verification_status === "coverage_unverified" ? "Cellular coverage unverified" : e.verification_status === "eligibility_unverified" ? "Grant eligibility unverified" : "None"))}
          {row("In your plan", status)}
        </tbody>
      </table>
      {cols.map((e) => (
        <p key={e.census_tract_geoid} className="small">
          <b>{e.inputs.tract_label}:</b> {e.rationale}
        </p>
      ))}
    </aside>
  );
}
