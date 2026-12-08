import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";

/** The signed-in user, or null. Cached per request so a page reads the session once. */
export const getCurrentUser = cache(async () => {
  await io(); // Auth.js generates random values, so keep this out of the static shell.
  const session = await auth();
  return session?.user ?? null;
});

/** The signed-in user for server components. Repeats the proxy check, never trusting it alone. */
export async function requireUser(callbackUrl: string) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return user;
}
