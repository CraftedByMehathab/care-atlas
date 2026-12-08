import { auth } from "@/auth";
import { unauthenticated } from "@/lib/api-error";

export async function GET() {
  const session = await auth();
  if (!session?.user) return unauthenticated();

  const { id, name, email } = session.user;
  return Response.json({ id, name, email });
}
