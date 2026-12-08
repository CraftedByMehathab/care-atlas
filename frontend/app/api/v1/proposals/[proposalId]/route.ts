import { withApiErrors } from "@/lib/api-error";
import { getProposal } from "@/lib/planning/proposals";
import { requireUserId } from "@/lib/planning/request";

export const GET = (
  _: Request,
  ctx: RouteContext<"/api/v1/proposals/[proposalId]">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { proposalId } = await ctx.params;
    return Response.json(await getProposal(userId, proposalId));
  });
