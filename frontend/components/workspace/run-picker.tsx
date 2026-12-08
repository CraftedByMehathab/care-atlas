import type { RunSummary } from "@/lib/contract/types";
import { formatUsd } from "@/lib/money";

export const runLabel = (run: RunSummary) =>
  `Run ${run.sequence} · ${formatUsd(run.budget_cents)} · ${run.source === "chat" ? "Atlas" : "budget control"}`;

/** Selects which saved run every step shows. Earlier runs stay readable. */
export function RunPicker({
  runs,
  runId,
  onSelect,
}: {
  runs: RunSummary[];
  runId: string | null;
  onSelect: (runId: string) => void;
}) {
  if (!runs.length) return null;
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">Selected run</span>
      <select
        value={runId ?? ""}
        onChange={(event) => onSelect(event.target.value)}
        className="rounded-md bg-card px-3 py-2 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {[...runs].reverse().map((run) => (
          <option key={run.run_id} value={run.run_id}>
            {runLabel(run)}
          </option>
        ))}
      </select>
    </label>
  );
}
