"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AllocationSummary } from "@/components/workspace/allocation/allocation-summary";
import { AllocationTable } from "@/components/workspace/allocation/allocation-table";
import { LoadError } from "@/components/workspace/load-error";
import type { StepProps } from "@/components/workspace/step-view";
import { ApiClientError, newKey, postJson } from "@/lib/client/api";
import { useResource } from "@/lib/client/use-resource";
import type { AllocationRun } from "@/lib/contract/types";
import { formatUsd } from "@/lib/money";

/** Proposal: Atlas's first allocation for the scenario budget, always run 1. */
export function ProposalStep({ scenario, onRunSaved }: StepProps) {
  const first = scenario.runs[0];
  const run = useResource<AllocationRun>(
    first ? `/runs/${first.run_id}` : null,
  );
  const [key] = useState(newKey);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [saving, setSaving] = useState(false);

  async function calculate() {
    setSaving(true);
    setError(null);
    try {
      const saved = await postJson<AllocationRun>(
        `/scenarios/${scenario.scenario_id}/runs`,
        { budget_cents: scenario.budget_cents, base_run_id: null },
        key,
      );
      onRunSaved(saved.run_id);
    } catch (caught) {
      setError(caught as ApiClientError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Proposal
        </h1>
        <p className="text-muted-foreground">
          Atlas&apos;s first funding split between wireline subsidies and tablet
          kits.
        </p>
      </header>
      {!first && (
        <div className="flex flex-col items-start gap-3 rounded-lg bg-card p-5">
          <p>
            No proposal yet for the {formatUsd(scenario.budget_cents)} budget.
          </p>
          <Button onClick={calculate} disabled={saving}>
            {saving ? "Calculating" : "Calculate the proposal"}
          </Button>
        </div>
      )}
      {error && <LoadError error={error} onRetry={calculate} />}
      {run.error && <LoadError error={run.error} onRetry={run.reload} />}
      {run.data && (
        <>
          <AllocationSummary run={run.data} />
          <AllocationTable run={run.data} />
        </>
      )}
    </>
  );
}
