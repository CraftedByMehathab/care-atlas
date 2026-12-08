import { IconBrandGoogle } from "@tabler/icons-react";
import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";

export function SignInButton({ callbackUrl }: { callbackUrl: string }) {
  return (
    <form
      action={async () => {
        "use server";
        await signIn("google", { redirectTo: callbackUrl });
      }}
    >
      <Button type="submit" size="lg">
        <IconBrandGoogle aria-hidden />
        Sign in with Google
      </Button>
    </form>
  );
}
