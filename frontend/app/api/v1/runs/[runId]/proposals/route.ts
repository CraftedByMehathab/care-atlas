import { withApiErrors } from "@/lib/api-error";
import { idempotent } from "@/lib/planning/idempotency";
import { draftProposal } from "@/lib/planning/proposals";
import { idempotencyKey, requireUserId } from "@/lib/planning/request";

export const POST = (
  request: Request,
  ctx: RouteContext<"/api/v1/runs/[runId]/proposals">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { runId } = await ctx.params;
    const key = idempotencyKey(request);
    return idempotent(
      { userId, operation: "draft_proposal", key },
      { runId },
      async () => ({
        status: 201,
        body: await draftProposal(userId, runId),
      }),
    );
  });
