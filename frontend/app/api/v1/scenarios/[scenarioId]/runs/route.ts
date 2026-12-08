import { withApiErrors } from "@/lib/api-error";
import { idempotent } from "@/lib/planning/idempotency";
import {
  budgetCents,
  idempotencyKey,
  jsonBody,
  optionalId,
  requireUserId,
} from "@/lib/planning/request";
import { createRun } from "@/lib/planning/runs";

/** The budget control's edit. Chat reaches the same allocation through Atlas. */
export const POST = (
  request: Request,
  ctx: RouteContext<"/api/v1/scenarios/[scenarioId]/runs">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { scenarioId } = await ctx.params;
    const key = idempotencyKey(request);
    const body = await jsonBody(request);
    const cents = budgetCents(body.budget_cents);
    const base = optionalId(body.base_run_id, "base_run_id");
    const input = { scenarioId, budget_cents: cents, base_run_id: base };
    return idempotent(
      { userId, operation: "create_run", key },
      input,
      async () => ({
        status: 201,
        body: await createRun(userId, scenarioId, cents, base),
      }),
    );
  });
