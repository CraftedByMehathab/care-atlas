/** Request plumbing shared by the /api/v1 planning routes. */
import { auth } from "@/auth";
import { ApiError, invalidInput } from "@/lib/api-error";

/** The signed-in user's ID. Repeats the proxy's check; never trusts it alone. */
export async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new ApiError(
      401,
      "unauthenticated",
      "Sign in to use the CareAtlas API.",
    );
  }
  return session.user.id;
}

export function idempotencyKey(request: Request) {
  const key = request.headers.get("Idempotency-Key")?.trim();
  if (!key || key.length > 200) {
    throw invalidInput(
      "Send an Idempotency-Key header of up to 200 characters.",
    );
  }
  return key;
}

export async function jsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw invalidInput("Send a JSON object.");
  }
  return body;
}

export function budgetCents(value: unknown) {
  if (
    !Number.isSafeInteger(value) ||
    (value as number) < 0 ||
    (value as number) > 10_000_000_000
  ) {
    throw invalidInput(
      "budget_cents must be a whole number of cents from 0 to 10,000,000,000.",
    );
  }
  return value as number;
}

export function optionalId(value: unknown, field: string) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string")
    throw invalidInput(`${field} must be a string or null.`);
  return value;
}
