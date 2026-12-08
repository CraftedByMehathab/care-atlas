import { withApiErrors } from "@/lib/api-error";
import { memoFile } from "@/lib/planning/proposals";
import { requireUserId } from "@/lib/planning/request";

export const GET = (
  _: Request,
  ctx: RouteContext<"/api/v1/artifacts/[artifactId]/download">,
) =>
  withApiErrors(async () => {
    const userId = await requireUserId();
    const { artifactId } = await ctx.params;
    const file = await memoFile(userId, artifactId);
    return new Response(file.bytes as BodyInit, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  });
