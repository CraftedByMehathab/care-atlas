import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { runLabel } from "@/components/workspace/run-picker";
import { NewScenarioForm } from "@/components/workspace/new-scenario-form";
import { requireUser } from "@/lib/current-user";
import { listScenarios } from "@/lib/planning/scenarios";

export const metadata = { title: "Planning workspace · CareAtlas" };

export default function DashboardPage() {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-12"
    >
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        Planning workspace
      </h1>
      <Suspense
        fallback={
          <p className="text-muted-foreground">Loading your scenarios</p>
        }
      >
        <Scenarios />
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

async function Scenarios() {
  const user = await requireUser("/dashboard");
  const scenarios = await listScenarios(user.id!);
  return (
    <>
      <div className="flex items-center justify-between gap-4 rounded-lg bg-card p-4">
        <p>
          Signed in as{" "}
          <span className="font-medium">{user.name ?? user.email}</span>
        </p>
        <SignOutButton />
      </div>
      <NewScenarioForm />
      <section
        aria-labelledby="scenarios-title"
        className="flex flex-col gap-3"
      >
        <h2 id="scenarios-title" className="font-heading text-xl font-semibold">
          Your scenarios
        </h2>
        {scenarios.length === 0 ? (
          <p className="text-muted-foreground">
            No scenarios yet. Create one to start planning.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {scenarios.map((scenario) => {
              const latest = scenario.runs.at(-1);
              return (
                <li key={scenario.scenario_id}>
                  <Link
                    href={`/dashboard/${scenario.scenario_id}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-card p-4 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="font-medium">
                      Scenario from{" "}
                      {new Date(scenario.created_at).toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                    <span className="font-mono text-sm text-muted-foreground">
                      {latest
                        ? `${scenario.runs.length} runs · latest ${runLabel(latest)}`
                        : "No runs yet"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
