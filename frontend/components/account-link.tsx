import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

type HeaderUser = { name?: string | null; email?: string | null };

/** Sign in when signed out, or the user's name linking to the workspace. */
export function AccountLink({ user }: { user: HeaderUser | null }) {
  if (!user) {
    return (
      <Link
        href="/signin"
        className={buttonVariants({ size: "sm", variant: "outline" })}
      >
        Sign in
      </Link>
    );
  }
  const displayName = user.name || user.email || "Your workspace";
  return (
    <Link
      href="/dashboard"
      title={displayName}
      className={buttonVariants({
        size: "sm",
        variant: "ghost",
        className: "max-w-40 justify-start",
      })}
    >
      <span className="truncate">{displayName}</span>
    </Link>
  );
}

/** Holds the account link's place while the session streams in. */
export function AccountLinkFallback() {
  return <span aria-hidden className="block h-9 w-20" />;
}
