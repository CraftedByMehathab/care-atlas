"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import geoJson from "@/fixtures/geo.json";
import { LAYERS, binColor, layerById, type LayerId } from "@/lib/layers";
import type { AllocationRun, EvidenceRow } from "@/lib/types";
import { Tag } from "./ui";

interface Shape {
  d: string;
  bbox: number[];
  cx: number;
  cy: number;
}
interface County extends Shape {
  county_fips: string;
  county_name: string;
  covered: boolean;
}
interface Point {
  x: number;
  y: number;
  name: string;
  facility_type: string;
  city: string;
  safety_net?: boolean;
  closure_year?: number;
}
const geo = geoJson as unknown as {
  width: number;
  height: number;
  state: { d: string; bbox: number[] };
  counties: County[];
  tracts: Record<string, Shape>;
  facilities: Point[];
  closures: Point[];
};

interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

const pad = (b: number[], p: number): View => {
  const w = b[2] - b[0];
  const h = b[3] - b[1];
  const m = Math.max(w, h) * p;
  return { x: b[0] - m, y: b[1] - m, w: w + 2 * m, h: h + 2 * m };
};
/** The two layers a planner needs most; the rest sit under "More layers". */
const MAIN_LAYERS: LayerId[] = ["predicted_gap", "interventions"];
const STATE_VIEW = pad(geo.state.bbox, 0.03);
/** Opening extent: the six covered counties with their uncovered neighbours in view. */
const covered = geo.counties.filter((c) => c.covered);
const HOME_VIEW = pad(
  [Math.min(...covered.map((c) => c.bbox[0])), Math.min(...covered.map((c) => c.bbox[1])), Math.max(...covered.map((c) => c.bbox[2])), Math.max(...covered.map((c) => c.bbox[3]))],
  0.12,
);

interface Props {
  rows: EvidenceRow[];
  /** GEOIDs that pass the current filters. Others are dimmed. */
  visible: Set<string>;
  layer: LayerId;
  onLayer: (l: LayerId) => void;
  county: string;
  onCounty: (fips: string) => void;
  selected: string | null;
  compare: string | null;
  onSelect: (geoid: string) => void;
  run: AllocationRun | null;
  expanded: boolean;
  onExpand: () => void;
}

export default function MapView(p: Props) {
  const layer = layerById(p.layer);
  const byId = useMemo(() => new Map(p.rows.map((r) => [r.census_tract_geoid, r])), [p.rows]);
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 460 });
  const [view, setView] = useState<View>(HOME_VIEW);
  const [hover, setHover] = useState<{ x: number; y: number; title: string; lines: string[] } | null>(null);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The county filter drives the map extent, so filtering and zooming stay in step.
  const [lastCounty, setLastCounty] = useState(p.county);
  if (p.county !== lastCounty) {
    setLastCounty(p.county);
    const c = geo.counties.find((x) => x.county_fips === p.county);
    setView(c ? pad(c.bbox, 0.08) : HOME_VIEW);
  }

  // Map units per screen pixel, so markers and labels keep a constant screen size.
  const k = Math.max(view.w / size.w, view.h / size.h);
  const zoom = (f: number) =>
    setView((v) => {
      const w = Math.min(STATE_VIEW.w * 1.2, Math.max(8, v.w * f));
      const h = (w / v.w) * v.h;
      return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h };
    });

  const status = useMemo(() => new Map((p.run?.rows ?? []).map((r) => [r.geoid, r.status])), [p.run]);
  const countyName = p.county === "all" ? null : geo.counties.find((c) => c.county_fips === p.county)?.county_name;
  const selRow = p.selected ? byId.get(p.selected) : null;
  const showPoints = p.layer === "facilities";
  const stateLevel = view.w > 120;

  const tip = (e: React.MouseEvent, title: string, lines: string[]) => {
    const r = boxRef.current!.getBoundingClientRect();
    setHover({ x: e.clientX - r.left, y: e.clientY - r.top, title, lines });
  };

  return (
    <section className={`map ${p.expanded ? "map-expanded" : ""}`} aria-label="Map of covered census tracts">
      <div className="map-bar">
        <div className="seg" role="tablist" aria-label="Map layer">
          {LAYERS.filter((l) => MAIN_LAYERS.includes(l.id)).map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === p.layer} className={l.id === p.layer ? "on" : ""} onClick={() => p.onLayer(l.id)}>
              {l.short}
            </button>
          ))}
        </div>
        <select className={`more-layers ${MAIN_LAYERS.includes(p.layer) ? "" : "on"}`} aria-label="More map layers" value={MAIN_LAYERS.includes(p.layer) ? "" : p.layer} onChange={(e) => e.target.value && p.onLayer(e.target.value as LayerId)}>
          <option value="">More layers</option>
          {LAYERS.filter((l) => !MAIN_LAYERS.includes(l.id)).map((l) => (
            <option key={l.id} value={l.id}>
              {l.short}
            </option>
          ))}
        </select>
        <nav className="crumbs" aria-label="Geographic level">
          <button onClick={() => p.onCounty("all")} disabled={p.county === "all"}>
            Mississippi
          </button>
          {countyName && (
            <>
              <span aria-hidden="true">›</span>
              <span>{countyName} County</span>
            </>
          )}
          {selRow && (
            <>
              <span aria-hidden="true">›</span>
              <span>{selRow.inputs.tract_label}</span>
            </>
          )}
        </nav>
        <button className="btn btn-ghost btn-sm" onClick={p.onExpand} aria-pressed={p.expanded}>
          {p.expanded ? "Restore layout" : "Expand map"}
        </button>
      </div>

      <div
        className="map-box"
        ref={boxRef}
        onMouseLeave={() => setHover(null)}
        onMouseDown={(e) => (drag.current = { x: e.clientX, y: e.clientY, view, moved: false })}
        onMouseMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
          if (d.moved) setView({ ...d.view, x: d.view.x - dx * k, y: d.view.y - dy * k });
        }}
        onMouseUp={() => setTimeout(() => (drag.current = null), 0)}
      >
        <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label={`${layer.label} by census tract`}>
          <defs>
            <pattern id="uncovered" width={6 * k} height={6 * k} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={6 * k} height={6 * k} fill="#f4f5f3" />
              <line x1="0" y1="0" x2="0" y2={6 * k} stroke="#d3d7d3" strokeWidth={1.6 * k} />
            </pattern>
          </defs>
          <path d={geo.state.d} fill="url(#uncovered)" />
          {geo.counties.map((c) => (
            <path
              key={c.county_fips}
              d={c.d}
              className={c.covered ? "county county-covered" : "county"}
              onMouseMove={c.covered ? undefined : (e) => tip(e, `${c.county_name} County`, ["Not in the covered sample. No data, which is different from low need."])}
            />
          ))}
          {p.rows.map((r) => {
            const s = geo.tracts[r.census_tract_geoid];
            if (!s) return null;
            const dim = !p.visible.has(r.census_tract_geoid);
            const st = status.get(r.census_tract_geoid);
            return (
              <path
                key={r.census_tract_geoid}
                d={s.d}
                className={`tract ${dim ? "tract-dim" : ""}`}
                fill={binColor(layer, r)}
                tabIndex={0}
                role="button"
                aria-label={`${r.inputs.tract_label}, ${r.inputs.county_name} County: ${layer.format(r)}`}
                onClick={() => {
                  if (!drag.current?.moved) p.onSelect(r.census_tract_geoid);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    p.onSelect(r.census_tract_geoid);
                  }
                }}
                onMouseMove={(e) =>
                  tip(e, `${r.inputs.tract_label} · ${r.inputs.county_name}`, [
                    layer.format(r),
                    ...(p.layer !== "predicted_gap" ? [LAYERS[0].format(r)] : []),
                    ...(st ? [`Allocation: ${st}`] : []),
                  ])
                }
              />
            );
          })}
          {geo.counties
            .filter((c) => c.covered)
            .map((c) => (
              <path key={c.county_fips} d={c.d} className="county-outline" />
            ))}
          {[p.compare, p.selected].map((g, i) =>
            g && geo.tracts[g] ? <path key={g} d={geo.tracts[g].d} className={i === 0 ? "tract-compare" : "tract-selected"} /> : null,
          )}
          {showPoints &&
            geo.facilities.map((f, i) => (
              <circle
                key={`f${i}`}
                cx={f.x}
                cy={f.y}
                r={(f.safety_net ? 4 : 3) * k}
                className={f.safety_net ? "pt-safety" : "pt-facility"}
                onMouseMove={(e) => tip(e, f.name, [f.facility_type, f.safety_net ? "Safety-net clinic" : "Active facility", f.city])}
              />
            ))}
          {showPoints &&
            geo.closures.map((c, i) => (
              <g key={`c${i}`} transform={`translate(${c.x} ${c.y}) scale(${k})`} className="pt-closure" onMouseMove={(e) => tip(e, c.name, [`Closed ${c.closure_year}`, c.facility_type, c.city])}>
                <circle r="7" fill="transparent" stroke="none" />
                <path d="M-4,-4L4,4M-4,4L4,-4" />
              </g>
            ))}
          {stateLevel &&
            geo.counties
              .filter((c) => c.covered)
              .map((c) => (
                <text
                  key={c.county_fips}
                  x={c.cx}
                  y={c.bbox[1] - 3 * k}
                  fontSize={11 * k}
                  className="county-label"
                  tabIndex={0}
                  role="button"
                  aria-label={`Zoom to ${c.county_name} County`}
                  onClick={() => p.onCounty(c.county_fips)}
                  onKeyDown={(e) => e.key === "Enter" && p.onCounty(c.county_fips)}
                >
                  {c.county_name}
                </text>
              ))}
        </svg>

        <div className="map-zoom">
          <button onClick={() => zoom(0.6)} aria-label="Zoom in">
            +
          </button>
          <button onClick={() => zoom(1.6)} aria-label="Zoom out">
            −
          </button>
          <button onClick={() => (p.county === "all" ? setView(HOME_VIEW) : p.onCounty("all"))} aria-label="Reset to the covered counties" title="Reset to the covered counties">
            ⌂
          </button>
          <button onClick={() => setView(STATE_VIEW)} aria-label="Show all of Mississippi" title="Show all of Mississippi">
            MS
          </button>
        </div>

        <div className="legend">
          <div className="legend-title">
            {layer.legendTitle} <Tag kind={layer.provenance} />
          </div>
          <ul>
            {layer.bins.map((b) => (
              <li key={b.label}>
                <i style={{ background: b.color }} />
                {b.label}
              </li>
            ))}
            <li>
              <i className="sw-uncovered" />
              Not in covered sample
            </li>
            {showPoints && (
              <>
                <li>
                  <i className="sw-dot sw-safety" />
                  Safety-net clinic
                </li>
                <li>
                  <i className="sw-dot sw-facility" />
                  Other active facility
                </li>
                <li>
                  <i className="sw-x">×</i>
                  Closure, last 10 years
                </li>
              </>
            )}
          </ul>
        </div>

        {hover && (
          <div className="map-tip" style={{ left: Math.min(hover.x + 12, size.w - 230), top: Math.min(hover.y + 12, size.h - 80) }}>
            <strong>{hover.title}</strong>
            {hover.lines.map((l) => (
              <div key={l}>{l}</div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
