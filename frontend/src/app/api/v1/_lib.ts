import { HttpError } from "@/lib/fixture/store";

let seq = 0;

/** Runs a fixture operation and maps failures to the contract's error body. */
export async function handle<T>(status: number, op: () => T | Promise<T>): Promise<Response> {
  try {
    return Response.json(await op(), { status });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, "internal", e instanceof Error ? e.message : "Unexpected error");
    seq += 1;
    return Response.json(
      { error: { code: err.code, message: err.message, retryable: err.retryable, request_id: `req_fixture_${seq}` } },
      { status: err.status },
    );
  }
}

export const key = (req: Request) => req.headers.get("Idempotency-Key");
