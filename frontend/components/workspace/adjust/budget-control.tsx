"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/workspace/load-error";
import { ApiClientError, newKey, postJson } from "@/lib/client/api";
import type { AllocationRun } from "@/lib/contract/types";
import { dollarsToCents } from "@/lib/money";

interface Props {
  scenarioId: string;
  baseRunId: string | null;
  budgetCents: number;
  onSaved: (runId: string) => void;
  onStale: () => void;
}

/**
 * Changes the budget through the same allocation operation chat uses. One
 * idempotency key per edit, so "Try again" after a failure can't save twice.
 */
export function BudgetControl({
  scenarioId,
  baseRunId,
  budgetCents,
  onSaved,
  onStale,
}: Props) {
  const id = useId();
  const [value, setValue] = useState(String(budgetCents / 100));
  const [key, setKey] = useState(newKey);
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);

  async function save() {
    const cents = dollarsToCents(value);
    setInvalid(cents === null);
    if (cents === null) return;
    setSaving(true);
    setError(null);
    try {
      const run = await postJson<AllocationRun>(
        `/scenarios/${scenarioId}/runs`,
        { budget_cents: cents, base_run_id: baseRunId },
        key,
      );
      setKey(newKey());
      onSaved(run.run_id);
    } catch (caught) {
      const failure = caught as ApiClientError;
      if (failure.status === 409) {
        setKey(newKey());
        onStale();
      } else {
        setError(failure);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="flex flex-col gap-3 rounded-lg bg-card p-5"
    >
      <label htmlFor={id} className="font-medium">
        Budget in US dollars
      </label>
      <div className="flex flex-wrap items-start gap-3">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setKey(newKey());
          }}
          className="w-48 rounded-md bg-background px-3 py-2 font-mono tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-destructive"
        />
        <Button type="submit" disabled={saving}>
          {saving ? "Saving run" : "Save as a new run"}
        </Button>
      </div>
      {invalid && (
        <p id={`${id}-error`} className="text-sm text-negative">
          Enter an amount from $0 to $100,000,000 with at most two decimal
          places.
        </p>
      )}
      {error && <LoadError error={error} onRetry={() => void save()} />}
    </form>
  );
}
