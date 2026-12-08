import Link from "next/link";
import { cn } from "@/lib/utils";

export const STEPS = [
  { id: "discover", label: "Discover" },
  { id: "proposal", label: "Proposal" },
  { id: "adjust", label: "Adjust" },
  { id: "evaluate", label: "Evaluate" },
] as const;

export type Step = (typeof STEPS)[number]["id"];

/** The four steps in order. Links keep the selected run and tract. */
export function StepNav({
  step,
  params,
}: {
  step: Step;
  params: URLSearchParams;
}) {
  return (
    <nav aria-label="Planning steps">
      <ol className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {STEPS.map((item, index) => {
          const next = new URLSearchParams(params);
          next.set("step", item.id);
          const current = item.id === step;
          return (
            <li key={item.id}>
              <Link
                href={`?${next}`}
                scroll={false}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  current
                    ? "bg-card text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="font-mono text-xs">{index + 1}</span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
