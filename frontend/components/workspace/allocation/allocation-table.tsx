"use client";

import { useState } from "react";
import { AllocationStatus } from "@/components/allocation-status";
import type { AllocationRow, AllocationRun } from "@/lib/contract/types";
import { formatUsd } from "@/lib/money";

const ORDER = { funded: 0, conditional: 1, deferred: 2, ineligible: 3 };
const INTERVENTION = {
  wireline_subsidy: "Wireline subsidy",
  tablet_kit: "Tablet kits",
};
const key = (row: AllocationRow) => `${row.geoid}:${row.intervention}`;

function change(row: AllocationRow, before: AllocationRow | undefined) {
  if (!before) return "New";
  const delta = row.cost_cents - before.cost_cents;
  if (delta) return `${delta > 0 ? "+" : "−"}${formatUsd(Math.abs(delta))}`;
  return before.status === row.status ? "No change" : `Was ${before.status}`;
}

const FILTERS = {
  funded: { label: "Funded", show: ["funded"] },
  candidates: {
    label: "Funded and conditional",
    show: ["funded", "conditional"],
  },
  all: {
    label: "All rows",
    show: ["funded", "conditional", "deferred", "ineligible"],
  },
};
type Filter = keyof typeof FILTERS;

/**
 * Rows by tract and intervention, funded rows first. The filter reaches the
 * conditional, deferred and ineligible rows; a summary line keeps hidden
 * conditional tablet kits and their reason in view. With a base run, each row
 * also shows what changed, compared by GEOID and intervention.
 */
export function AllocationTable({
  run,
  base,
}: {
  run: AllocationRun;
  base?: AllocationRun | null;
}) {
  const [filter, setFilter] = useState<Filter>("funded");
  const before = new Map(base?.rows.map((row) => [key(row), row]));
  const shown = FILTERS[filter].show as string[];
  const rows = [...run.rows]
    .filter((row) => shown.includes(row.status))
    .sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] || a.geoid.localeCompare(b.geoid),
    );
  const conditional = run.rows.filter((row) => row.status === "conditional");

  return (
    <section
      aria-label={`Run ${run.sequence} rows`}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        {!shown.includes("conditional") && conditional.length > 0 ? (
          <p
            className="text-sm text-muted-foreground"
            data-testid="conditional-summary"
          >
            <span className="font-medium text-warning">
              {conditional.length} tablet kit rows are conditional.
            </span>{" "}
            {conditional[0].reason}
          </p>
        ) : (
          <span />
        )}
        <label className="flex items-center gap-2 text-sm">
          Show
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as Filter)}
            className="rounded-md bg-card px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {Object.entries(FILTERS).map(([value, option]) => (
              <option key={value} value={value}>
                {option.label} (
                {run.rows.filter((r) => option.show.includes(r.status)).length})
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto rounded-lg bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Allocation rows for run {run.sequence}
          </caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Tract
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Intervention
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Status
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Units
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Cost
              </th>
              {base && (
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Change from run {base.sequence}
                </th>
              )}
              <th scope="col" className="px-3 py-2 font-medium">
                Reason
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={base ? 7 : 6}
                  className="px-3 py-4 text-muted-foreground"
                >
                  No {FILTERS[filter].label.toLowerCase()} rows in this run.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr
                key={key(row)}
                data-testid="allocation-row"
                data-status={row.status}
              >
                <td className="px-3 py-2">
                  <span className="font-mono">{row.geoid}</span>
                  <span className="block text-xs text-muted-foreground">
                    {row.county_name}
                  </span>
                </td>
                <td className="px-3 py-2">{INTERVENTION[row.intervention]}</td>
                <td className="px-3 py-2">
                  <AllocationStatus status={row.status} />
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {row.status === "funded"
                    ? row.funded_units.toLocaleString("en-US")
                    : `up to ${row.candidate_units.toLocaleString("en-US")}`}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {formatUsd(row.cost_cents)}
                </td>
                {base && (
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {change(row, before.get(key(row)))}
                  </td>
                )}
                <td className="max-w-80 px-3 py-2 text-muted-foreground">
                  {row.reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
