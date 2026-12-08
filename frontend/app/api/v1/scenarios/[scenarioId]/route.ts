import { withApiErrors } from "@/lib/api-error";
import { requireUserId } from "@/lib/planning/request";
import { ownedScenario, presentScenario } from "@/lib/planning/scenarios";

export const GET = (
  _: Request,
  ctx: RouteContext<"/api/v1/scenarios/[scenarioId]">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { scenarioId } = await ctx.params;
    return Response.json(
      presentScenario(await ownedScenario(userId, scenarioId)),
    );
  });
