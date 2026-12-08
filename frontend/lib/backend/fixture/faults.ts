/**
 * Test-only failure switches for the fixture backend. The e2e suite sets the
 * `careatlas-fixture-fault` cookie to `allocate` (the allocation call returns
 * 503) or `turn` (the chat stream ends with `failed`). The live backend never
 * reads it.
 */
import { cookies } from "next/headers";

export type Fault = "allocate" | "turn";

export async function activeFault(): Promise<Fault | null> {
  const value = (await cookies()).get("careatlas-fixture-fault")?.value;
  return value === "allocate" || value === "turn" ? value : null;
}
