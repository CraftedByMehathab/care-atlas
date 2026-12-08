"use client";

import { useMemo, useState } from "react";
import { INTERVENTION_LABELS, checkupRate, isBelow, pct, vsState } from "@/lib/format";
import { noDeviceShare, unservedShare, type LayerId } from "@/lib/layers";
import type { AllocationRun, EvidenceRow } from "@/lib/types";
import { TractCompare, TractDetail } from "./DetailPanel";
import MapView from "./MapView";
import { Empty, StatusPill, Tag } from "./ui";

export interface DiscoverFilters {
  county: string;
  barrier: string;
  context: string;
  query: string;
}
export const NO_FILTERS: DiscoverFilters = { county: "all", barrier: "all", context: "all", query: "" };

export const BARRIERS: Record<string, { label: string; test: (e: EvidenceRow) => boolean }> = {
  all: { label: "All barriers", test: () => true },
  infrastructure: { label: "Missing broadband is the barrier", test: (e) => e.recommendation === "wireline_subsidy" },
  device: { label: "Missing devices are the barrier", test: (e) => e.recommendation === "tablet_kit" },
  tablet_unfit: { label: "Tablet kits a poor fit", test: (e) => e.tablet_fit !== "candidate" },
  closure: { label: "Within 25 km of a closure", test: (e) => e.near_closure },
  none: { label: "No intervention fits", test: (e) => e.recommendation === "none" },
};

type SortKey = "rank" | "tract" | "county" | "pred" | "obs" | "unserved" | "device" | "clinic" | "reco";
const SORTS: Record<SortKey, (e: EvidenceRow) => number | string> = {
  rank: (e) => e.need_rank,
  tract: (e) => e.census_tract_geoid,
  county: (e) => e.inputs.county_name,
  pred: (e) => e.predicted_gap_pp,
  obs: (e) => e.observed_gap_pp,
  unserved: unservedShare,
  device: noDeviceShare,
  clinic: (e) => e.inputs.nearest_safety_net_km,
  reco: (e) => e.recommendation,
};

interface Props {
  rows: EvidenceRow[] | null;
  run: AllocationRun | null;
  filters: DiscoverFilters;
  onFilters: (f: DiscoverFilters) => void;
  layer: LayerId;
  onLayer: (l: LayerId) => void;
  selected: string | null;
  compare: string | null;
  onSelect: (g: string | null) => void;
  onCompare: (g: string | null) => void;
  onContrast: () => void;
  onAsk: (q: string) => void;
  onEvidence: () => void;
  onPlan: (g: string) => void;
}

export default function Discover(p: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "rank", dir: 1 });
  const [expanded, setExpanded] = useState(false);
  const [picking, setPicking] = useState(false);
  const f = p.filters;
  const rows = useMemo(() => p.rows ?? [], [p.rows]);

  const counties = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => m.set(r.county_fips, r.inputs.county_name));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = f.query.trim().toLowerCase();
    const out = rows.filter(
      (r) =>
        (f.county === "all" || r.county_fips === f.county) &&
        (BARRIERS[f.barrier] ?? BARRIERS.all).test(r) &&
        (f.context === "all" || r.inputs.rural_urban_context === f.context) &&
        (!q || `${r.inputs.tract_label} ${r.inputs.county_name} ${r.census_tract_geoid}`.toLowerCase().includes(q)),
    );
    const get = SORTS[sort.key];
    return out.sort((a, b) => {
      const x = get(a);
      const y = get(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || a.need_rank - b.need_rank;
    });
  }, [rows, f, sort]);

  const visible = useMemo(() => new Set(filtered.map((r) => r.census_tract_geoid)), [filtered]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.census_tract_geoid, r])), [rows]);
  const sel = p.selected ? byId.get(p.selected) ?? null : null;
  const cmp = p.compare ? byId.get(p.compare) ?? null : null;
  const status = useMemo(() => new Map((p.run?.rows ?? []).map((r) => [r.geoid, r.status])), [p.run]);
  const set = (patch: Partial<DiscoverFilters>) => p.onFilters({ ...f, ...patch });
  const active = f.county !== "all" || f.barrier !== "all" || f.context !== "all" || f.query !== "";

  const pick = (g: string) => {
    if (picking && p.selected && g !== p.selected) {
      p.onCompare(g);
      setPicking(false);
    } else {
      p.onSelect(g);
    }
  };

  const th = (key: SortKey, label: React.ReactNode, cls = "", help = "") => (
    <th scope="col" className={cls} title={help || undefined} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === "rank" || key === "tract" || key === "county" ? 1 : -1 }))}>
        {label}
        <span aria-hidden="true">{sort.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</span>
      </button>
    </th>
  );

  if (!p.rows) {
    return (
      <div className="skeleton-stack" role="status" aria-label="Loading tract evidence">
        <div className="skeleton" style={{ height: 420 }} />
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  return (
    <div className="discover">
      <div className="filters" role="search">
        <label>
          <span>County</span>
          <select value={f.county} onChange={(e) => set({ county: e.target.value })}>
            <option value="all">All six counties</option>
            {counties.map(([fips, name]) => (
              <option key={fips} value={fips}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Barrier</span>
          <select value={f.barrier} onChange={(e) => set({ barrier: e.target.value })}>
            {Object.entries(BARRIERS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Context</span>
          <select value={f.context} onChange={(e) => set({ context: e.target.value })}>
            <option value="all">Rural and urban</option>
            <option value="Rural">Rural</option>
            <option value="Urban">Urban</option>
          </select>
        </label>
        <label className="grow">
          <span>Find tract</span>
          <input type="search" placeholder="Tract number, county or GEOID" value={f.query} onChange={(e) => set({ query: e.target.value })} />
        </label>
        <div className="filters-end">
          <span className="muted small" aria-live="polite">
            {filtered.length} of {rows.length} tracts
          </span>
          {active && (
            <button className="btn btn-sm btn-ghost" onClick={() => p.onFilters(NO_FILTERS)}>
              Clear filters
            </button>
          )}
          <button className="btn btn-sm" onClick={p.onContrast} title="Opens two tracts with similar predicted need and different matched interventions">
            Compare contrasting pair
          </button>
        </div>
      </div>

      <div className={`discover-top ${expanded ? "expanded" : ""} ${cmp ? "comparing" : ""}`}>
        <MapView
          rows={rows}
          visible={visible}
          layer={p.layer}
          onLayer={p.onLayer}
          county={f.county}
          onCounty={(c) => set({ county: c })}
          selected={p.selected}
          compare={p.compare}
          onSelect={pick}
          run={p.run}
          expanded={expanded}
          onExpand={() => setExpanded((v) => !v)}
        />
        {sel && cmp ? (
          <TractCompare a={sel} b={cmp} run={p.run} onClose={() => p.onCompare(null)} onSwap={() => { p.onSelect(cmp.census_tract_geoid); p.onCompare(sel.census_tract_geoid); }} />
        ) : sel ? (
          <div className="detail-wrap">
            {picking && (
              <div className="callout" role="status">
                Select a second tract on the map or in the table.{" "}
                <button className="link" onClick={() => setPicking(false)}>
                  Cancel
                </button>
              </div>
            )}
            <TractDetail row={sel} run={p.run} onCompare={() => setPicking(true)} onAsk={p.onAsk} onEvidence={p.onEvidence} onPlan={p.onPlan} />
          </div>
        ) : (
          <aside className="detail detail-empty">
            <h2>Community detail</h2>
            <p className="muted">Select a tract on the map or in the table to see its checkup rate, drivers, access evidence and suggested intervention.</p>
            <button className="btn btn-sm" onClick={p.onContrast}>
              Compare contrasting pair
            </button>
          </aside>
        )}
      </div>

      {!expanded && (
        <div className="table-wrap">
          {filtered.length > 0 && rows[0]?.inputs.state_checkup_benchmark_pct != null && (
            <p className="table-key">
              State routine checkup rate: <b>{(rows[0].inputs.state_checkup_benchmark_pct * 100).toFixed(1)}%</b> of adults. &ldquo;Below&rdquo; and &ldquo;above&rdquo; are percentage points against that rate. Click a column heading to sort.
            </p>
          )}
          {filtered.length === 0 ? (
            <Empty title="No tracts match these filters">
              <button className="btn btn-sm" onClick={() => p.onFilters(NO_FILTERS)}>
                Clear filters
              </button>
            </Empty>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  {th("rank", "Need rank", "num", "1 is the tract with the lowest predicted checkup rate.")}
                  {th("tract", "Tract")}
                  {th("county", "County")}
                  {th("pred", <>Predicted checkup rate <Tag kind="predicted" /></>, "num", "Share of adults the model expects to have had a routine checkup in the past year, and how far that is from the state rate.")}
                  {th("obs", <>Measured checkup rate <Tag kind="observed" /></>, "num", "The same rate as measured in CDC survey data.")}
                  {th("unserved", <>No broadband <Tag kind="modeled" /></>, "num", "Share of homes and businesses without adequate fixed broadband (below 25/3 Mbps). FCC modeled estimate.")}
                  {th("device", "No device", "num", "Share of households with no computer, tablet or smartphone.")}
                  {th("clinic", "Nearest clinic", "num", "Straight-line distance to the nearest safety-net clinic.")}
                  {th("reco", "Suggested intervention", "", "The intervention the rules match to this tract's barrier.")}
                  {p.run && <th scope="col" title="What your current plan does with the suggestion. Nothing is awarded.">In your plan</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const st = status.get(r.census_tract_geoid);
                  const on = r.census_tract_geoid === p.selected;
                  const isCmp = r.census_tract_geoid === p.compare;
                  return (
                    <tr key={r.census_tract_geoid} className={on ? "sel" : isCmp ? "cmp-row" : ""} onClick={() => pick(r.census_tract_geoid)} aria-selected={on}>
                      <td className="num">{r.need_rank}</td>
                      <td>
                        <button className="rowbtn" onClick={(e) => { e.stopPropagation(); pick(r.census_tract_geoid); }}>
                          {r.inputs.tract_label}
                        </button>
                        {r.near_closure && <span className="flag" title="Within 25 km of a facility closure">closure</span>}
                      </td>
                      <td>
                        {r.inputs.county_name} <span className="muted small">{r.inputs.rural_urban_context}</span>
                      </td>
                      <td className="num">
                        <b>{checkupRate(r.inputs.state_checkup_benchmark_pct, r.predicted_gap_pp)}</b> <span className={`vs ${isBelow(r.predicted_gap_pp) ? "up" : ""}`}>{vsState(r.predicted_gap_pp)}</span>
                      </td>
                      <td className="num">
                        {checkupRate(r.inputs.state_checkup_benchmark_pct, r.observed_gap_pp)} <span className={`vs ${isBelow(r.observed_gap_pp) ? "up" : ""}`}>{vsState(r.observed_gap_pp)}</span>
                      </td>
                      <td className="num">{pct(unservedShare(r))}</td>
                      <td className="num">{pct(noDeviceShare(r))}</td>
                      <td className="num">{r.inputs.nearest_safety_net_km.toFixed(1)} km</td>
                      <td>
                        <span className={`dot dot-${r.recommendation}`} />
                        {INTERVENTION_LABELS[r.recommendation]}
                      </td>
                      {p.run && <td>{st ? <StatusPill status={st} /> : <span className="muted">—</span>}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
