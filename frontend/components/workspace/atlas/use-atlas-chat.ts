"use client";

import { useState } from "react";
import { newKey, responseError } from "@/lib/client/api";
import { readFrames } from "@/lib/client/sse";

export interface ChatMessage {
  id: string;
  role: "planner" | "atlas";
  text: string;
  status: "streaming" | "done" | "failed";
}

const PROGRESS: Record<string, string> = {
  discovery: "Checking tract evidence",
  allocation: "Calculating the allocation",
  proposal: "Drafting the memo",
  evaluation: "Checking the evaluation",
};

const RECONNECTS = 3;

interface Options {
  sessionId: string;
  scenarioId: string;
  onRunSaved: (runId: string) => void;
  onStale: () => void;
}

/**
 * Sends a message to Atlas and streams the answer. A dropped stream repeats
 * the same POST and key with Last-Event-ID, so the turn resumes instead of
 * running again.
 */
export function useAtlasChat({
  sessionId,
  scenarioId,
  onRunSaved,
  onStale,
}: Options) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (
    id: string,
    change: (m: ChatMessage) => Partial<ChatMessage>,
  ) =>
    setMessages((all) =>
      all.map((m) => (m.id === id ? { ...m, ...change(m) } : m)),
    );

  async function send(
    text: string,
    baseRunId: string | null,
    geoid: string | null,
  ) {
    const key = newKey();
    const answerId = `${key}-answer`;
    setBusy(true);
    setMessages((all) => [
      ...all,
      { id: key, role: "planner", text, status: "done" },
      { id: answerId, role: "atlas", text: "", status: "streaming" },
    ]);
    const body = JSON.stringify({
      text,
      scenario_id: scenarioId,
      base_run_id: baseRunId,
      selected_geoid: geoid,
    });
    let lastId = 0;
    const finish = (status: ChatMessage["status"], note?: string) => {
      update(answerId, (m) => ({
        status,
        text: note ? `${m.text}${m.text ? "\n\n" : ""}${note}` : m.text,
      }));
      setProgress(null);
      setBusy(false);
    };

    for (let attempt = 0; attempt <= RECONNECTS; attempt++) {
      try {
        const response = await fetch(`/api/v1/sessions/${sessionId}/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key,
            ...(lastId ? { "Last-Event-ID": String(lastId) } : {}),
          },
          body,
        });
        if (!response.ok) {
          const error = await responseError(response);
          if (error.status === 409) onStale();
          return finish("failed", error.message);
        }
        for await (const frame of readFrames(response.body!)) {
          if (frame.id <= lastId) continue;
          lastId = frame.id;
          const data = frame.data as Record<string, string>;
          if (frame.event === "specialist_started")
            setProgress(PROGRESS[data.specialist] ?? "Working");
          if (frame.event === "answer_delta")
            update(answerId, (m) => ({ text: m.text + data.text }));
          if (frame.event === "run_saved") onRunSaved(data.run_id);
          if (frame.event === "completed") return finish("done");
          if (frame.event === "failed") return finish("failed", data.message);
        }
      } catch {
        // A network error: fall through and reconnect with Last-Event-ID.
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
    finish(
      "failed",
      "The connection to Atlas was lost. Your last saved run is unchanged.",
    );
  }

  return { messages, progress, busy, send };
}
