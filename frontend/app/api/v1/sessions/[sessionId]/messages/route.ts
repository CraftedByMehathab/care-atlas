import { withApiErrors } from "@/lib/api-error";
import {
  eventStream,
  parseMessage,
  startOrResume,
} from "@/lib/planning/messages";
import {
  idempotencyKey,
  jsonBody,
  requireUserId,
} from "@/lib/planning/request";

/**
 * One Atlas turn as SSE. Repeating the POST with the same key and the last
 * processed event ID in Last-Event-ID resumes the same turn after that event.
 */
export const POST = (
  request: Request,
  ctx: RouteContext<"/api/v1/sessions/[sessionId]/messages">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { sessionId } = await ctx.params;
    const key = idempotencyKey(request);
    const input = parseMessage(await jsonBody(request));
    const messageId = await startOrResume(userId, sessionId, key, input);
    const after = Number(request.headers.get("Last-Event-ID") ?? 0) || 0;
    return new Response(eventStream(messageId, after), {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  });
