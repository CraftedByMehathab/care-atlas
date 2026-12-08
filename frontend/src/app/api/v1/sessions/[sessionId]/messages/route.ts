import { atlasEvents } from "@/lib/fixture/atlas";
import { scenarioForSession } from "@/lib/fixture/store";
import { handle } from "../../../_lib";

let seq = 0;

/**
 * POST: talk to Atlas. Responds with text/event-stream using the contract's
 * event names. Replies are scripted (see src/lib/fixture/atlas.ts).
 * Resume with Last-Event-ID is not implemented in the fixture.
 */
export async function POST(req: Request, ctx: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await ctx.params;
  const body = await req.json();
  try {
    scenarioForSession(sessionId);
  } catch (e) {
    return handle(200, () => {
      throw e;
    });
  }
  seq += 1;
  const events = atlasEvents({
    message_id: `msg_${String(seq).padStart(3, "0")}`,
    text: String(body.text ?? ""),
    scenario_id: body.scenario_id,
    base_run_id: body.base_run_id ?? null,
    selected_geoid: body.selected_geoid ?? null,
  });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let id = 0;
      for (const e of events) {
        id += 1;
        controller.enqueue(enc.encode(`id: ${id}\nevent: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`));
        await new Promise((r) => setTimeout(r, e.event === "answer_delta" ? 12 : 250));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
