import { withApiErrors } from "@/lib/api-error";
import { planningBackend } from "@/lib/backend";
import { requireUserId } from "@/lib/planning/request";

/** Tract shapes, facilities and closures for the Discover map. No funding figures. */
export const GET = () =>
  withApiErrors(async () => {
    await requireUserId();
    return Response.json(await planningBackend().mapData(), {
      headers: { "Cache-Control": "private, max-age=3600" },
    });
  });
