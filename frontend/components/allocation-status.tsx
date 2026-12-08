import { cn } from "@/lib/utils";

export type AllocationStatusKind =
  "funded" | "conditional" | "deferred" | "ineligible";

const STATUS_STYLE: Record<
  AllocationStatusKind,
  { label: string; className: string }
> = {
  funded: { label: "Funded", className: "text-positive" },
  conditional: { label: "Conditional", className: "text-warning" },
  deferred: { label: "Deferred", className: "text-negative" },
  ineligible: { label: "Ineligible", className: "text-muted-foreground" },
};

/** Allocation row status: color plus text, never color alone. */
export function AllocationStatus({ status }: { status: AllocationStatusKind }) {
  const { label, className } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium",
        className,
      )}
    >
      <span aria-hidden className="size-2 rounded-full bg-current" />
      {label}
    </span>
  );
}
