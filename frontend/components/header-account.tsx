import { AccountLink } from "@/components/account-link";
import { getCurrentUser } from "@/lib/current-user";

/** Reads the session at request time. Render it inside <Suspense>. */
export async function HeaderAccount() {
  return <AccountLink user={await getCurrentUser()} />;
}
