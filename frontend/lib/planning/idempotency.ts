/**
 * Idempotency for POSTs, as the contract requires: a repeated key with the
 * same input returns the first result; with other input it returns 409.
 * Keys are scoped to the caller and operation. Failures are not stored, so a
 * retry after a 503 tries again.
 */
import { createHash } from "node:crypto";
import { conflict } from "@/lib/api-error";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";

export interface Result {
  status: number;
  body: unknown;
}

export const requestHash = (input: unknown) =>
  createHash("sha256").update(JSON.stringify(input)).digest("hex");

export async function idempotent(
  scope: { userId: string; operation: string; key: string },
  input: unknown,
  work: () => Promise<Result>,
): Promise<Response> {
  const hash = requestHash(input);
  const where = { userId_operation_key: scope };
  const stored = await db.idempotencyRecord.findUnique({ where });
  if (stored) return replay(stored, hash);

  const result = await work();
  try {
    await db.idempotencyRecord.create({
      data: {
        ...scope,
        requestHash: hash,
        status: result.status,
        body: result.body as object,
      },
    });
  } catch (error) {
    // A concurrent request with the same key finished first; return its result.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return replay((await db.idempotencyRecord.findUnique({ where }))!, hash);
    }
    throw error;
  }
  return Response.json(result.body, { status: result.status });
}

function replay(
  stored: { requestHash: string; status: number; body: unknown },
  hash: string,
) {
  if (stored.requestHash !== hash) {
    throw conflict(
      "This Idempotency-Key was already used with different input.",
    );
  }
  return Response.json(stored.body, { status: stored.status });
}
