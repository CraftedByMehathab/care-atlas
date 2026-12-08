import { withApiErrors } from "@/lib/api-error";
import { requireUserId } from "@/lib/planning/request";
import { getReports } from "@/lib/planning/runs";

export const GET = (
  _: Request,
  ctx: RouteContext<"/api/v1/runs/[runId]/reports">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { runId } = await ctx.params;
    return Response.json(await getReports(userId, runId));
  });
