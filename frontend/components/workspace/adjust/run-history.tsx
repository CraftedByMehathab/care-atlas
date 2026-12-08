"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { runLabel } from "@/components/workspace/run-picker";
import type { RunSummary } from "@/lib/contract/types";
import { cn } from "@/lib/utils";

/** Every saved run, newest first. Each stays readable. */
export function RunHistory({
  runs,
  runId,
}: {
  runs: RunSummary[];
  runId: string | null;
}) {
  const params = useSearchParams();
  return (
    <section aria-labelledby="history-title" className="rounded-lg bg-card p-5">
      <h2 id="history-title" className="font-medium">
        Run history
      </h2>
      <ol className="mt-2 flex flex-col gap-1 text-sm">
        {[...runs].reverse().map((run) => {
          const next = new URLSearchParams(params);
          next.set("run", run.run_id);
          return (
            <li key={run.run_id}>
              <Link
                href={`?${next}`}
                scroll={false}
                aria-current={run.run_id === runId ? "true" : undefined}
                className={cn(
                  "block rounded-md px-2 py-1 font-mono outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  run.run_id === runId
                    ? "bg-muted"
                    : "text-citation hover:underline",
                )}
              >
                {runLabel(run)}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
