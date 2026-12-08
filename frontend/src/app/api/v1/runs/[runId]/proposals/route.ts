import { createProposal, idempotent } from "@/lib/fixture/store";
import { handle, key } from "../../../_lib";

export async function POST(req: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  return handle(201, () => idempotent(key(req), `proposal:${runId}`, () => createProposal(runId)));
}
