import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Workspace } from "@/components/workspace/workspace";
import { ApiError } from "@/lib/api-error";
import { requireUser } from "@/lib/current-user";
import { ownedScenario, presentScenario } from "@/lib/planning/scenarios";

export const metadata = { title: "Scenario · CareAtlas" };

export default function ScenarioPage({
  params,
}: PageProps<"/dashboard/[scenarioId]">) {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6"
    >
      <Link
        href="/dashboard"
        className="self-start text-sm text-citation underline-offset-4 hover:underline"
      >
        All scenarios
      </Link>
      <Suspense
        fallback={<p className="text-muted-foreground">Loading the scenario</p>}
      >
        <LoadedWorkspace params={params} />
      </Suspense>
    </main>
  );
}

async function LoadedWorkspace({
  params,
}: {
  params: Promise<{ scenarioId: string }>;
}) {
  const { scenarioId } = await params;
  const user = await requireUser(`/dashboard/${scenarioId}`);
  const scenario = await ownedScenario(user.id!, scenarioId).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return <Workspace initial={presentScenario(scenario)} />;
}
