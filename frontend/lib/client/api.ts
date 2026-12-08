/** Browser calls to /api/v1. Errors carry the contract's error body. */

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

async function failure(response: Response) {
  const body = await response.json().catch(() => null);
  const error = body?.error;
  return new ApiClientError(
    response.status,
    error?.code ?? "unknown",
    error?.message ?? "Something went wrong. Try again.",
    error?.retryable ?? response.status >= 500,
  );
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { cache: "no-store" });
  if (!response.ok) throw await failure(response);
  return response.json();
}

/**
 * POSTs with an Idempotency-Key. Pass the same key to retry one user action,
 * so a retry never saves a second run or approval.
 */
export async function postJson<T>(
  path: string,
  body: unknown,
  key: string,
): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response);
  return response.json();
}

export const newKey = () => crypto.randomUUID();

export { failure as responseError };
