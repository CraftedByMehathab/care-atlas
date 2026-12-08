import { approve, idempotent } from "@/lib/fixture/store";
import { handle, key } from "../../../_lib";

/** POST: the explicit approval action. Freezes the proposal version and run and creates the simulated evaluation. */
export async function POST(req: Request, ctx: { params: Promise<{ proposalId: string }> }) {
  const { proposalId } = await ctx.params;
  const body = await req.json();
  return handle(201, () => idempotent(key(req), `approval:${proposalId}`, () => approve(proposalId, body)));
}
