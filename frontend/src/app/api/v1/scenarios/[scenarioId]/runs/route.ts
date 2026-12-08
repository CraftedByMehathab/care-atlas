import { createRun, idempotent } from "@/lib/fixture/store";
import { handle, key } from "../../../_lib";

/** POST: calculate or edit a budget. Chat edits call the same createRun operation. */
export async function POST(req: Request, ctx: { params: Promise<{ scenarioId: string }> }) {
  const { scenarioId } = await ctx.params;
  const body = await req.json();
  // Small delay so the loading state is visible against the in-process fixture.
  await new Promise((r) => setTimeout(r, 450));
  return handle(201, () => idempotent(key(req), `run:${scenarioId}`, () => createRun(scenarioId, body)));
}
