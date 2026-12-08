import { Button } from "@/components/ui/button";
import type { ApiClientError } from "@/lib/client/api";

/** A failed load or edit. The last saved run stays on screen; this offers a retry. */
export function LoadError({
  error,
  onRetry,
}: {
  error: ApiClientError | Error;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted px-4 py-3 text-sm"
    >
      <p className="text-negative">{error.message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
