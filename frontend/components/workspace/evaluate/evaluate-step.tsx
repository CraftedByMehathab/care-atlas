"use client";

import { MemoPanel } from "@/components/workspace/evaluate/memo-panel";
import { ProjectedReportsView } from "@/components/workspace/evaluate/projected-reports";
import { LoadError } from "@/components/workspace/load-error";
import type { StepProps } from "@/components/workspace/step-view";
import { useResource } from "@/lib/client/use-resource";
import type { AllocationRun, ProjectedReports } from "@/lib/contract/types";

/** Evaluate: projected reports and the board memo for the selected run. */
export function EvaluateStep({
  runId,
  run,
}: StepProps & { run: AllocationRun | null }) {
  const reports = useResource<ProjectedReports>(
    runId ? `/runs/${runId}/reports` : null,
  );

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Evaluate
        </h1>
        <p className="text-muted-foreground">
          Projections for the selected run, for comparing options. They are not
          impact estimates.
        </p>
      </header>
      {!runId && (
        <p className="text-muted-foreground">
          This scenario has no saved run yet.
        </p>
      )}
      {reports.error && (
        <LoadError error={reports.error} onRetry={reports.reload} />
      )}
      {reports.data && run && (
        <>
          <ProjectedReportsView
            reports={reports.data}
            sequence={run.sequence}
          />
          <MemoPanel
            key={runId}
            runId={run.run_id}
            sequence={run.sequence}
            proposalId={reports.data.proposal_id}
            onChanged={reports.reload}
          />
        </>
      )}
    </>
  );
}
