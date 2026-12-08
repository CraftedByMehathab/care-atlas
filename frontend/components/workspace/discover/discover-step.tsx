"use client";

import { EvidencePanel } from "@/components/workspace/discover/evidence-panel";
import { TractMap } from "@/components/workspace/discover/tract-map";
import { TractTable } from "@/components/workspace/discover/tract-table";
import { LoadError } from "@/components/workspace/load-error";
import type { StepProps } from "@/components/workspace/step-view";
import { useResource } from "@/lib/client/use-resource";
import type {
  AllocationRun,
  EvidenceResponse,
  MapData,
} from "@/lib/contract/types";

/** Discover: which covered tracts need funding, and why. */
export function DiscoverStep({
  runId,
  run,
  tract,
  onSelectTract,
}: StepProps & { run: AllocationRun | null }) {
  const evidence = useResource<EvidenceResponse>(
    runId ? `/runs/${runId}/evidence` : null,
  );
  const map = useResource<MapData>("/map");

  if (!runId)
    return (
      <p className="text-muted-foreground">
        This scenario has no saved run yet.
      </p>
    );
  if (evidence.error)
    return <LoadError error={evidence.error} onRetry={evidence.reload} />;
  if (!evidence.data)
    return <p className="text-muted-foreground">Loading tract evidence</p>;

  const rows = evidence.data.rows;
  const selected = rows.find((row) => row.census_tract_geoid === tract) ?? null;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Discover
        </h1>
        <p className="text-muted-foreground">
          {rows.length} covered tracts, ranked by predicted checkup gap. Select
          a tract to see its evidence.
        </p>
      </header>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        {map.data ? (
          <TractMap
            map={map.data}
            rows={rows}
            selected={tract}
            onSelect={onSelectTract}
          />
        ) : (
          <p className="text-muted-foreground">
            {map.error ? map.error.message : "Loading the map"}
          </p>
        )}
        {selected ? (
          <EvidencePanel row={selected} evidence={evidence.data} />
        ) : (
          <p className="rounded-lg bg-card p-5 text-sm text-muted-foreground">
            No tract selected.
          </p>
        )}
      </div>
      <TractTable
        rows={rows}
        run={run}
        selected={tract}
        onSelect={onSelectTract}
      />
    </>
  );
}
