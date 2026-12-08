import { getProposal } from "@/lib/fixture/store";
import { handle } from "../../_lib";

export async function GET(_req: Request, ctx: { params: Promise<{ proposalId: string }> }) {
  const { proposalId } = await ctx.params;
  return handle(200, () => getProposal(proposalId));
}
