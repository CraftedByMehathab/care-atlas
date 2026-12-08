import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireUser } from "@/lib/current-user";

export const metadata = { title: "Planning workspace · CareAtlas" };

export default function DashboardPage() {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-24"
    >
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        Planning workspace
      </h1>
      <p className="text-muted-foreground">
        The planning workspace is coming next.
      </p>
      <Suspense
        fallback={<p className="text-muted-foreground">Loading your account</p>}
      >
        <SignedInUser />
      </Suspense>
      <Link
        href="/"
        className="text-citation underline-offset-4 hover:underline"
      >
        Back to the CareAtlas overview
      </Link>
    </main>
  );
}

async function SignedInUser() {
  const user = await requireUser("/dashboard");
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg bg-card p-4">
      <p>
        Signed in as{" "}
        <span className="font-medium">{user.name ?? user.email}</span>
      </p>
      <SignOutButton />
    </div>
  );
}
