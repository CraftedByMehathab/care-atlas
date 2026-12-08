import { setFailNextRun } from "@/lib/fixture/store";

/** Fixture-only: arm a one-time 503 on the next allocation so the failed-recalculation state can be shown. */
export async function POST(req: Request) {
  const body = await req.json();
  setFailNextRun(Boolean(body.fail_next_run));
  return Response.json({ fail_next_run: Boolean(body.fail_next_run) });
}
