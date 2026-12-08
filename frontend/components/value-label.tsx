import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type ValueKind =
  "Hypothetical" | "Illustrative" | "Modeled" | "Predicted" | "Estimated";

/** Marks a value at the point of use, as BRAND.md requires for anything not observed. */
export function ValueLabel({
  kind,
  className,
}: {
  kind: ValueKind;
  className?: string;
}) {
  return (
    <Badge
      variant="secondary"
      className={cn("rounded-sm bg-muted px-1.5 py-0.5", className)}
    >
      {kind}
    </Badge>
  );
}
