import { connection } from "next/server";
import { COSTS, IMPACT, MODEL, RULES, ALL_REFS, SNAPSHOT_ID } from "@/lib/fixture/engine";

/** Extension to contract v1: model card, rules and cost assumptions for the methodology drawer. */
export async function GET() {
  await connection();
  return Response.json({ model: MODEL, rules: RULES, costs: COSTS, impact: IMPACT, sources: ALL_REFS, snapshot_id: SNAPSHOT_ID });
}
