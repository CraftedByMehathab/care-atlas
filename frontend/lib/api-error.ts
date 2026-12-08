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
