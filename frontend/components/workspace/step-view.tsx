"use client";

import { AdjustStep } from "@/components/workspace/adjust/adjust-step";
import { DiscoverStep } from "@/components/workspace/discover/discover-step";
import { EvaluateStep } from "@/components/workspace/evaluate/evaluate-step";
import { ProposalStep } from "@/components/workspace/proposal/proposal-step";
import type { Step } from "@/components/workspace/step-nav";
import { LoadError } from "@/components/workspace/load-error";
import { useResource } from "@/lib/client/use-resource";
import type { AllocationRun, Scenario } from "@/lib/contract/types";

export interface StepProps {
  scenario: Scenario;
  runId: string | null;
  tract: string | null;
  onSelectTract: (geoid: string | null) => void;
  onRunSaved: (runId: string) => void;
  onStale: () => void;
  onChanged: () => void;
}

/** Loads the selected run once and hands it to the current step. */
export function StepView({ step, ...props }: StepProps & { step: Step }) {
  const run = useResource<AllocationRun>(
    props.runId ? `/runs/${props.runId}` : null,
  );

  if (run.error) return <LoadError error={run.error} onRetry={run.reload} />;
  const loaded = run.data;

  return (
    <section aria-label="Step" className="flex min-w-0 flex-col gap-6">
      {step === "discover" && <DiscoverStep {...props} run={loaded} />}
      {step === "proposal" && <ProposalStep {...props} />}
      {step === "adjust" && <AdjustStep {...props} run={loaded} />}
      {step === "evaluate" && <EvaluateStep {...props} run={loaded} />}
    </section>
  );
}
