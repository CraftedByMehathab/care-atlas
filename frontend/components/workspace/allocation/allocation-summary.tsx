import type { AllocationRun } from "@/lib/contract/types";
import { formatUsd } from "@/lib/money";

/** The run's totals. Funded costs plus remaining always equal the budget. */
export function AllocationSummary({ run }: { run: AllocationRun }) {
  const fundedTracts = new Set(
    run.rows.filter((r) => r.status === "funded").map((r) => r.geoid),
  ).size;
  const tablets = run.rows
    .filter((r) => r.status === "conditional")
    .reduce((sum, r) => sum + r.candidate_units, 0);
  const items = [
    ["Budget", formatUsd(run.budget_cents)],
    ["Proposed", formatUsd(run.proposed_cents)],
    ["Remaining", formatUsd(run.remaining_cents)],
    ["Funded tracts", String(fundedTracts)],
    ["Conditional tablet kits, upper bound", tablets.toLocaleString("en-US")],
  ];
  return (
    <section
      aria-label={`Run ${run.sequence} totals`}
      className="flex flex-col gap-3 rounded-lg bg-card p-5"
    >
      <p className="text-sm text-muted-foreground">
        Run {run.sequence}, saved by{" "}
        {run.source === "chat" ? "Atlas" : "the budget control"} on{" "}
        {new Date(run.created_at).toLocaleString("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
        })}
        .{run.data_mode === "fixture" && " Fixture data."}
      </p>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {items.map(([term, value]) => (
          <div key={term}>
            <dt className="text-xs text-muted-foreground">{term}</dt>
            <dd
              className="font-mono text-lg tabular-nums"
              data-testid={`total-${term.split(" ")[0].toLowerCase()}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Rule {run.rule_version}, unit costs {run.cost_assumption_version} (demo
        assumptions).
      </p>
    </section>
  );
}
