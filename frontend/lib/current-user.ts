import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

/** The signed-in user for server components. Repeats the proxy check, never trusting it alone. */
export async function requireUser(callbackUrl: string) {
  await io(); // Auth.js generates random values, so keep this out of the static shell.
  const session = await auth();
  if (!session?.user) {
    redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return session.user;
}
