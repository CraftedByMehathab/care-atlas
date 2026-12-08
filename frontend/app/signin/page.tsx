import { Suspense } from "react";
import { SignInButton } from "@/components/auth/sign-in-button";

export const metadata = { title: "Sign in · CareAtlas" };

export default function SignInPage({ searchParams }: PageProps<"/signin">) {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-24"
    >
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Sign in to CareAtlas
        </h1>
        <p className="text-muted-foreground">
          Use your Google account to open the planning workspace.
        </p>
      </div>
      <Suspense>
        <SignInForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SignInForm({
  searchParams,
}: Pick<PageProps<"/signin">, "searchParams">) {
  const { callbackUrl } = await searchParams;
  return (
    <SignInButton
      callbackUrl={typeof callbackUrl === "string" ? callbackUrl : "/dashboard"}
    />
  );
}
