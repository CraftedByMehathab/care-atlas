import { getScenario } from "@/lib/fixture/store";
import { handle } from "../../_lib";

export async function GET(_req: Request, ctx: { params: Promise<{ scenarioId: string }> }) {
  const { scenarioId } = await ctx.params;
  return handle(200, () => getScenario(scenarioId));
}
