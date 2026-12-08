import { evidence } from "@/lib/fixture/engine";
import { getRun } from "@/lib/fixture/store";
import { handle } from "../../../_lib";

export async function GET(_req: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  return handle(200, () => ({ run_id: getRun(runId).run_id, rows: evidence() }));
}
