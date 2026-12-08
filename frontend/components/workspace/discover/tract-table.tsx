"use client";

import { AllocationStatus } from "@/components/allocation-status";
import { ValueLabel } from "@/components/value-label";
import type { AllocationRun, EvidenceRow } from "@/lib/contract/types";
import { formatPp } from "@/lib/money";
import { cn } from "@/lib/utils";

const pp = (value: number | null) =>
  value === null ? "Unavailable" : formatPp(value);

/** Tracts ranked by predicted gap, with the selected run's status for each intervention. */
export function TractTable({
  rows,
  run,
  selected,
  onSelect,
}: {
  rows: EvidenceRow[];
  run: AllocationRun | null;
  selected: string | null;
  onSelect: (geoid: string) => void;
}) {
  const status = (geoid: string, intervention: string) =>
    run?.rows.find((r) => r.geoid === geoid && r.intervention === intervention)
      ?.status;

  return (
    <div className="overflow-x-auto rounded-lg bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">
          Covered tracts ranked by predicted checkup gap
        </caption>
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Rank
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Tract
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              County
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Predicted gap <ValueLabel kind="Predicted" className="ml-1" />
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Observed gap
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Wireline
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Tablet kits
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const geoid = row.census_tract_geoid;
            const wireline = status(geoid, "wireline_subsidy");
            const tablet = status(geoid, "tablet_kit");
            return (
              <tr key={geoid} className={cn(selected === geoid && "bg-muted")}>
                <td className="px-3 py-2 font-mono tabular-nums">
                  {index + 1}
                </td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    aria-pressed={selected === geoid}
                    onClick={() => onSelect(geoid)}
                    className="rounded-sm text-left text-citation underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {row.tract_label}
                    <span className="block font-mono text-xs text-muted-foreground">
                      {geoid}
                    </span>
                  </button>
                </td>
                <td className="px-3 py-2">{row.county_name}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {pp(row.predicted_gap_pp)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {pp(row.observed_gap_pp)}
                </td>
                <td className="px-3 py-2">
                  {wireline && <AllocationStatus status={wireline} />}
                </td>
                <td className="px-3 py-2">
                  {tablet && <AllocationStatus status={tablet} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
