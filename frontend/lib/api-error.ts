/** Error body from the frontend–backend contract: docs/frontend-backend-contract.md. */
export function apiError(
  status: number,
  code: string,
  message: string,
  retryable = false,
) {
  return Response.json(
    { error: { code, message, retryable, request_id: crypto.randomUUID() } },
    { status },
  );
}

export const unauthenticated = () =>
  apiError(401, "unauthenticated", "Sign in to use the CareAtlas API.");

/** Thrown by the planning services; `withApiErrors` turns it into the contract body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}

// Another user's resource is reported as unknown, so IDs reveal nothing.
export const notFound = (what: string) =>
  new ApiError(404, "not_found", `${what} was not found.`);

export const conflict = (message: string) =>
  new ApiError(409, "conflict", message);

export const invalidInput = (message: string) =>
  new ApiError(422, "invalid_input", message);

export const upstreamUnavailable = (message: string) =>
  new ApiError(503, "upstream_unavailable", message, true);

/** Runs a route body and maps a thrown `ApiError` to its contract response. */
export async function withApiErrors(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) {
      return apiError(error.status, error.code, error.message, error.retryable);
    }
    throw error;
  }
}
