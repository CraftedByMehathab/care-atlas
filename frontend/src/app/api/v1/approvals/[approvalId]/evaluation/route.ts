import { getEvaluation } from "@/lib/fixture/store";
import { handle } from "../../../_lib";

/** Extension to contract v1: the labeled simulation fixture keyed to an approval event. */
export async function GET(_req: Request, ctx: { params: Promise<{ approvalId: string }> }) {
  const { approvalId } = await ctx.params;
  return handle(200, () => getEvaluation(approvalId));
}
