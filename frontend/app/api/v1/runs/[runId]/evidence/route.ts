import { withApiErrors } from "@/lib/api-error";
import { requireUserId } from "@/lib/planning/request";
import { getEvidence } from "@/lib/planning/runs";

export const GET = (
  _: Request,
  ctx: RouteContext<"/api/v1/runs/[runId]/evidence">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { runId } = await ctx.params;
    return Response.json(await getEvidence(userId, runId));
  });
