"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/workspace/load-error";
import { ApiClientError, newKey, postJson } from "@/lib/client/api";
import type { AllocationRun, Scenario } from "@/lib/contract/types";
import { dollarsToCents } from "@/lib/money";

/**
 * Creates a scenario for the covered Mississippi sample, then its first run
 * (the Proposal), and opens the workspace on the Proposal step.
 */
export function NewScenarioForm() {
  const id = useId();
  const router = useRouter();
  const [value, setValue] = useState("2000000");
  const [keys] = useState(() => ({ scenario: newKey(), run: newKey() }));
  const [state, setState] = useState<"idle" | "saving" | "invalid">("idle");
  const [error, setError] = useState<ApiClientError | null>(null);

  async function create(event?: React.FormEvent) {
    event?.preventDefault();
    const cents = dollarsToCents(value);
    if (cents === null) return setState("invalid");
    setState("saving");
    setError(null);
    try {
      const scenario = await postJson<Scenario>(
        "/scenarios",
        { state_code: "MS", county_fips: [], budget_cents: cents },
        keys.scenario,
      );
      const run = await postJson<AllocationRun>(
        `/scenarios/${scenario.scenario_id}/runs`,
        { budget_cents: cents, base_run_id: null },
        keys.run,
      );
      router.push(
        `/dashboard/${scenario.scenario_id}?step=proposal&run=${run.run_id}`,
      );
    } catch (caught) {
      setError(caught as ApiClientError);
      setState("idle");
    }
  }

  return (
    <form
      onSubmit={create}
      className="flex flex-col gap-3 rounded-lg bg-card p-5"
    >
      <h2 className="font-medium">New scenario</h2>
      <p className="text-sm text-muted-foreground">
        The 65 covered tracts in Leflore, Coahoma, Bolivar, Washington,
        Sunflower and Hinds counties.
      </p>
      <label htmlFor={id} className="text-sm font-medium">
        Budget in US dollars
      </label>
      <div className="flex flex-wrap items-start gap-3">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          aria-invalid={state === "invalid"}
          aria-describedby={state === "invalid" ? `${id}-error` : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setState("idle");
          }}
          className="w-48 rounded-md bg-background px-3 py-2 font-mono tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-destructive"
        />
        <Button type="submit" disabled={state === "saving"}>
          {state === "saving" ? "Preparing the proposal" : "Create scenario"}
        </Button>
      </div>
      {state === "invalid" && (
        <p id={`${id}-error`} className="text-sm text-negative">
          Enter an amount from $0 to $100,000,000 with at most two decimal
          places.
        </p>
      )}
      {error && <LoadError error={error} onRetry={() => void create()} />}
    </form>
  );
}
