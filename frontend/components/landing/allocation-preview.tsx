import {
  AllocationStatus,
  type AllocationStatusKind,
} from "@/components/allocation-status";
import { ValueLabel } from "@/components/value-label";

type PreviewRow = {
  tract: string;
  intervention: string;
  status: AllocationStatusKind;
  reason: string;
};

const PREVIEW_ROWS: PreviewRow[] = [
  {
    tract: "Tract A",
    intervention: "Wireline subsidy",
    status: "funded",
    reason: "High predicted checkup gap and unserved locations",
  },
  {
    tract: "Tract B",
    intervention: "Tablet kit",
    status: "conditional",
    reason: "Cellular coverage needs verification",
  },
  {
    tract: "Tract C",
    intervention: "Wireline subsidy",
    status: "deferred",
    reason: "Does not fit the reduced budget",
  },
];

/** A static mock of the Adjust step. Sample rows only, never real tracts. */
export function AllocationPreview() {
  return (
    <aside
      aria-label="Illustrative allocation preview"
      className="flex flex-col gap-5 rounded-lg bg-card p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-heading font-semibold">Adjust</p>
        <ValueLabel kind="Illustrative" />
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-md bg-muted px-4 py-3">
        <span className="text-sm text-muted-foreground">Budget</span>
        <span className="flex items-center gap-2">
          <span className="tabular font-mono text-lg font-semibold">
            $1.4 million
          </span>
          <ValueLabel kind="Hypothetical" />
        </span>
      </div>
      <ul className="flex flex-col gap-4">
        {PREVIEW_ROWS.map((row) => (
          <li key={row.tract} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {row.tract} · {row.intervention}
              </span>
              <AllocationStatus status={row.status} />
            </div>
            <p className="text-sm text-muted-foreground">{row.reason}</p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Sample rows, not real tracts or results.
      </p>
    </aside>
  );
}
