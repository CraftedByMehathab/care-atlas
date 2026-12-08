import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { Client } from "pg";
import { testEnv } from "./test-env";

/** Signs a browser in without Google by writing a User and Session row, as the Prisma adapter would. */
export async function signInAs(context: BrowserContext, name: string) {
  const userId = randomUUID();
  const sessionToken = randomUUID();
  const email = `${userId}@example.test`;
  const client = new Client({ connectionString: testEnv.DATABASE_URL });
  await client.connect();
  await client.query(
    `INSERT INTO "User" (id, name, email, "updatedAt") VALUES ($1, $2, $3, now())`,
    [userId, name, email],
  );
  await client.query(
    `INSERT INTO "Session" ("sessionToken", "userId", expires, "updatedAt")
     VALUES ($1, $2, now() + interval '1 day', now())`,
    [sessionToken, userId],
  );
  await client.end();
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: sessionToken,
      url: testEnv.AUTH_URL,
    },
  ]);
  return { userId, email };
}
