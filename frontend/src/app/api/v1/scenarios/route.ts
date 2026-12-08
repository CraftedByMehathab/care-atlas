import { createScenario, idempotent } from "@/lib/fixture/store";
import { handle, key } from "../_lib";

/** POST /api/v1/scenarios: open a workspace. An empty county list selects the covered Mississippi sample. */
export async function POST(req: Request) {
  const body = await req.json();
  return handle(201, () => idempotent(key(req), "scenario", () => createScenario(body)));
}
