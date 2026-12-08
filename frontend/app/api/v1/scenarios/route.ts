import { withApiErrors } from "@/lib/api-error";
import { idempotent } from "@/lib/planning/idempotency";
import {
  idempotencyKey,
  jsonBody,
  requireUserId,
} from "@/lib/planning/request";
import { createScenario, listScenarios } from "@/lib/planning/scenarios";

export const GET = () =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    return Response.json({ scenarios: await listScenarios(userId) });
  });

export const POST = (request: Request) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const key = idempotencyKey(request);
    const body = await jsonBody(request);
    return idempotent(
      { userId, operation: "create_scenario", key },
      body,
      async () => ({
        status: 201,
        body: await createScenario(userId, body),
      }),
    );
  });
