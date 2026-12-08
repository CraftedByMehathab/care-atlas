import { withApiErrors } from "@/lib/api-error";
import { idempotent } from "@/lib/planning/idempotency";
import { approveProposal } from "@/lib/planning/proposals";
import {
  idempotencyKey,
  jsonBody,
  requireUserId,
} from "@/lib/planning/request";

/** Explicit approval: freezes this memo version and its run. */
export const POST = (
  request: Request,
  ctx: RouteContext<"/api/v1/proposals/[proposalId]/approvals">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { proposalId } = await ctx.params;
    const key = idempotencyKey(request);
    const body = await jsonBody(request);
    const input = { proposalId, run_id: body.run_id, version: body.version };
    return idempotent(
      { userId, operation: "approve", key },
      input,
      async () => ({
        status: 201,
        body: await approveProposal(userId, proposalId, input),
      }),
    );
  });
