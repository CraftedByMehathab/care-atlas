"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { AtlasPanel } from "@/components/workspace/atlas/atlas-panel";
import { useAtlasChat } from "@/components/workspace/atlas/use-atlas-chat";
import { RunPicker } from "@/components/workspace/run-picker";
import { STEPS, StepNav, type Step } from "@/components/workspace/step-nav";
import { StepView } from "@/components/workspace/step-view";
import { getJson } from "@/lib/client/api";
import type { Scenario } from "@/lib/contract/types";

/**
 * The planning workspace. The step, selected run and selected tract live in
 * the URL (?step=, ?run=, ?tract=), so a reload or a shared link keeps them.
 */
export function Workspace({ initial }: { initial: Scenario }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [scenario, setScenario] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);

  const step = (STEPS.find((s) => s.id === params.get("step"))?.id ??
    "discover") as Step;
  const runParam = params.get("run");
  const runId = scenario.runs.some((r) => r.run_id === runParam)
    ? runParam
    : scenario.current_run_id;
  const tract = params.get("tract");

  const setParams = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      for (const [name, value] of Object.entries(changes)) {
        if (value === null) next.delete(name);
        else next.set(name, value);
      }
      router.replace(`${pathname}?${next}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const reloadScenario = useCallback(async () => {
    const fresh = await getJson<Scenario>(`/scenarios/${scenario.scenario_id}`);
    setScenario(fresh);
    return fresh;
  }, [scenario.scenario_id]);

  const showRun = useCallback(
    async (newRunId: string | null) => {
      await reloadScenario();
      setParams({ run: newRunId });
    },
    [reloadScenario, setParams],
  );

  const showNewerRun = useCallback(async () => {
    const fresh = await reloadScenario();
    setParams({ run: fresh.current_run_id });
    setNotice(
      "A newer run was saved. It is shown now; review it before making another edit.",
    );
  }, [reloadScenario, setParams]);

  const chat = useAtlasChat({
    sessionId: scenario.session_id,
    scenarioId: scenario.scenario_id,
    onRunSaved: (id) => void showRun(id),
    onStale: () => void showNewerRun(),
  });

  const selected = scenario.runs.find((r) => r.run_id === runId);
  const context = `${selected ? `run ${selected.sequence}` : "no run yet"}${tract ? ` and tract ${tract}` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <StepNav step={step} params={params} />
        <RunPicker
          runs={scenario.runs}
          runId={runId}
          onSelect={(id) => setParams({ run: id })}
        />
      </div>
      {notice && (
        <p role="status" className="rounded-md bg-muted px-4 py-3 text-sm">
          {notice}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <StepView
          step={step}
          scenario={scenario}
          runId={runId}
          tract={tract}
          onSelectTract={(geoid) => setParams({ tract: geoid })}
          onRunSaved={(id) => {
            setNotice(null);
            void showRun(id);
          }}
          onStale={() => void showNewerRun()}
          onChanged={() => void reloadScenario()}
        />
        <AtlasPanel
          messages={chat.messages}
          progress={chat.progress}
          busy={chat.busy}
          context={context}
          onSend={(text) => {
            setNotice(null);
            void chat.send(text, scenario.current_run_id, tract);
          }}
        />
      </div>
    </div>
  );
}
