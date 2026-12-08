"use client";

import { GAP_BINS, gapClass } from "@/components/workspace/discover/gap-scale";
import { ValueLabel } from "@/components/value-label";
import type { EvidenceRow, MapData } from "@/lib/contract/types";
import { cn } from "@/lib/utils";

const PAD = 8;

/** The covered tracts shaded by predicted gap. Pointer selection; the table is the keyboard route. */
export function TractMap({
  map,
  rows,
  selected,
  onSelect,
}: {
  map: MapData;
  rows: EvidenceRow[];
  selected: string | null;
  onSelect: (geoid: string) => void;
}) {
  const boxes = rows
    .map((row) => map.tracts[row.census_tract_geoid]?.bbox)
    .filter(Boolean);
  const [minX, minY] = [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
  ];
  const [maxX, maxY] = [
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ];
  const viewBox = `${minX - PAD} ${minY - PAD} ${maxX - minX + 2 * PAD} ${maxY - minY + 2 * PAD}`;

  return (
    <figure className="flex flex-col gap-3 rounded-lg bg-card p-4">
      <svg
        viewBox={viewBox}
        role="img"
        aria-label={`Map of the ${rows.length} covered tracts, shaded by predicted checkup gap. Select a tract in the table below with the keyboard.`}
        className="h-auto max-h-[32rem] w-full"
        data-testid="tract-map"
      >
        {map.counties.map((county) => (
          <path
            key={county.county_fips}
            d={county.d}
            className="fill-none stroke-border"
            strokeWidth={0.6}
          />
        ))}
        {rows.map((row) => {
          const shape = map.tracts[row.census_tract_geoid];
          if (!shape) return null;
          return (
            <path
              key={row.census_tract_geoid}
              d={shape.d}
              data-geoid={row.census_tract_geoid}
              onClick={() => onSelect(row.census_tract_geoid)}
              className={cn(
                "cursor-pointer stroke-background",
                gapClass(row.predicted_gap_pp),
                selected === row.census_tract_geoid && "stroke-foreground",
              )}
              strokeWidth={selected === row.census_tract_geoid ? 1.6 : 0.4}
            >
              <title>{`${row.tract_label}, ${row.county_name} County`}</title>
            </path>
          );
        })}
        {map.facilities
          .filter((f) => f.safety_net)
          .map((f, i) => (
            <circle
              key={`f${i}`}
              cx={f.x}
              cy={f.y}
              r={1.4}
              className="fill-chart-2"
            />
          ))}
        {map.closures.map((c, i) => (
          <path
            key={`c${i}`}
            d={`M${c.x - 1.5},${c.y - 1.5}L${c.x + 1.5},${c.y + 1.5}M${c.x - 1.5},${c.y + 1.5}L${c.x + 1.5},${c.y - 1.5}`}
            className="stroke-negative"
            strokeWidth={0.7}
          />
        ))}
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          Predicted checkup gap <ValueLabel kind="Predicted" />
        </span>
        {GAP_BINS.map((bin) => (
          <span key={bin.label} className="flex items-center gap-1.5">
            <svg aria-hidden viewBox="0 0 10 10" className="size-3">
              <rect width="10" height="10" rx="2" className={bin.className} />
            </svg>
            {bin.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 10 10" className="size-3">
            <circle cx="5" cy="5" r="3" className="fill-chart-2" />
          </svg>
          Safety-net clinic
        </span>
        <span className="flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 10 10" className="size-3">
            <path
              d="M2,2L8,8M2,8L8,2"
              className="stroke-negative"
              strokeWidth={1.5}
            />
          </svg>
          Closed facility, last 10 years
        </span>
      </figcaption>
    </figure>
  );
}
