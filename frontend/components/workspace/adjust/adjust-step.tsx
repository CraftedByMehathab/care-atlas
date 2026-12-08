"use client";

import { AllocationSummary } from "@/components/workspace/allocation/allocation-summary";
import { AllocationTable } from "@/components/workspace/allocation/allocation-table";
import { BudgetControl } from "@/components/workspace/adjust/budget-control";
import { RunHistory } from "@/components/workspace/adjust/run-history";
import type { StepProps } from "@/components/workspace/step-view";
import { useResource } from "@/lib/client/use-resource";
import type { AllocationRun } from "@/lib/contract/types";

/** Adjust: change the budget here or in chat. Each accepted edit saves a new run. */
export function AdjustStep({
  scenario,
  runId,
  run,
  onRunSaved,
  onStale,
}: StepProps & { run: AllocationRun | null }) {
  const base = useResource<AllocationRun>(
    run?.base_run_id ? `/runs/${run.base_run_id}` : null,
  );
  const latest = scenario.runs.at(-1);

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Adjust
        </h1>
        <p className="text-muted-foreground">
          Change the budget with the control or ask Atlas in chat. Both save a
          new run the same way, and earlier runs stay readable.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_16rem] md:items-start">
        <div className="flex flex-col gap-2">
          {latest && (
            <BudgetControl
              key={latest.run_id}
              scenarioId={scenario.scenario_id}
              baseRunId={scenario.current_run_id}
              budgetCents={latest.budget_cents}
              onSaved={onRunSaved}
              onStale={onStale}
            />
          )}
          {latest && runId !== latest.run_id && (
            <p className="text-sm text-muted-foreground">
              You are viewing an earlier run. A new edit starts from run{" "}
              {latest.sequence}, the latest.
            </p>
          )}
        </div>
        <RunHistory runs={scenario.runs} runId={runId} />
      </div>
      {run && (
        <>
          <AllocationSummary run={run} />
          <AllocationTable run={run} base={base.data} />
        </>
      )}
    </>
  );
}
