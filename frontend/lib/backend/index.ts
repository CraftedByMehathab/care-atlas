/**
 * Picks the planning backend from CAREATLAS_BACKEND: `fixture` or `live`.
 * Unset means `fixture` in development and tests. A production server has no
 * default, so a deployment can't serve fixture data by accident.
 */
import { fixtureBackend } from "@/lib/backend/fixture";
import type { PlanningBackend } from "@/lib/backend/types";

export function planningBackend(): PlanningBackend {
  const choice =
    process.env.CAREATLAS_BACKEND ??
    (process.env.NODE_ENV === "production" ? undefined : "fixture");
  if (choice === "fixture") return fixtureBackend;
  if (choice === "live") {
    throw new Error(
      "The live backend arrives in PLAN.md 4f, after the agent owner's planning operations (4.0).",
    );
  }
  throw new Error("Set CAREATLAS_BACKEND to fixture or live.");
}
