import { evidence } from "@/lib/fixture/engine";
import { getScenario } from "@/lib/fixture/store";
import { handle } from "../../../_lib";

/**
 * Extension to contract v1: tract evidence for a scenario before any run exists.
 * The workspace opens on Discover without calculating an allocation, so it
 * cannot use GET /runs/{run_id}/evidence yet.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ scenarioId: string }> }) {
  const { scenarioId } = await ctx.params;
  return handle(200, () => ({ scenario_id: getScenario(scenarioId).scenario_id, rows: evidence() }));
}
