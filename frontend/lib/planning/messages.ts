/**
 * Chat turns. The turn runs apart from the HTTP response and saves every
 * translated event in MessageEvent. Responses, first or resumed, only read
 * those events. A dropped stream therefore resumes with the same POST and key
 * plus Last-Event-ID, on any instance, and never starts a second turn.
 */
import { conflict, invalidInput, notFound } from "@/lib/api-error";
import { planningBackend } from "@/lib/backend";
import type { SessionRef, TurnContext } from "@/lib/backend/types";
import type { ChatEvent } from "@/lib/contract/types";
import { db } from "@/lib/db";
import { createTranslator } from "@/lib/event-translation";
import { requestHash } from "@/lib/planning/idempotency";
import { recordRun } from "@/lib/planning/runs";
import { ownedScenario, sessionRef } from "@/lib/planning/scenarios";
import { Prisma } from "@/generated/prisma/client";

export interface MessageInput {
  text: string;
  scenario_id: string;
  base_run_id: string | null;
  selected_geoid: string | null;
}

export function parseMessage(body: Record<string, unknown>): MessageInput {
  const { text, scenario_id, base_run_id = null, selected_geoid = null } = body;
  if (typeof text !== "string" || !text.trim() || text.length > 4000) {
    throw invalidInput("text must be 1 to 4,000 characters.");
  }
  if (typeof scenario_id !== "string")
    throw invalidInput("scenario_id is required.");
  if (base_run_id !== null && typeof base_run_id !== "string") {
    throw invalidInput("base_run_id must be a string or null.");
  }
  if (selected_geoid !== null && !/^28\d{9}$/.test(String(selected_geoid))) {
    throw invalidInput(
      "selected_geoid must be an 11-digit Mississippi GEOID or null.",
    );
  }
  return {
    text: text.trim(),
    scenario_id,
    base_run_id,
    selected_geoid,
  } as MessageInput;
}

/** Finds the turn for this key, or starts it. Returns the message ID to stream. */
export async function startOrResume(
  userId: string,
  sessionId: string,
  key: string,
  input: MessageInput,
) {
  const scenario = await ownedScenario(userId, input.scenario_id);
  if (scenario.agentSessionId !== sessionId) throw notFound("The session");
  const hash = requestHash(input);
  const existing = await db.message.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey: key } },
  });
  if (existing) {
    if (existing.requestHash !== hash) {
      throw conflict(
        "This Idempotency-Key was already used with a different message.",
      );
    }
    return existing.id;
  }
  if (input.base_run_id !== scenario.currentRunId) {
    throw conflict(
      "A newer run exists. Review it before asking Atlas for another edit.",
    );
  }
  try {
    const message = await db.message.create({
      data: {
        scenarioId: scenario.id,
        userId,
        idempotencyKey: key,
        requestHash: hash,
        baseRunId: input.base_run_id,
      },
    });
    const baseRun = scenario.runs.find((run) => run.id === input.base_run_id);
    const context = {
      allocationUri: baseRun?.artifactUri ?? null,
      geoid: input.selected_geoid,
    };
    void runTurn(
      message.id,
      scenario.id,
      sessionRef(scenario),
      input.text,
      context,
    );
    return message.id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return startOrResume(userId, sessionId, key, input);
    }
    throw error;
  }
}

async function runTurn(
  messageId: string,
  scenarioId: string,
  ref: SessionRef,
  text: string,
  context: TurnContext,
) {
  let sequence = 0;
  const emit = (event: ChatEvent) =>
    db.messageEvent.create({
      data: {
        messageId,
        sequence: ++sequence,
        event: event.event,
        data: { message_id: messageId, ...event.data },
      },
    });
  let savedRunId: string | null = null;
  try {
    const translate = createTranslator();
    for await (const adkEvent of planningBackend().streamTurn(
      ref,
      text,
      context,
    )) {
      for (const turnEvent of translate(adkEvent)) {
        if (turnEvent.type === "error") throw new Error(turnEvent.message);
        if (turnEvent.type === "specialist_started") {
          await emit({
            event: "specialist_started",
            data: { specialist: turnEvent.specialist as never },
          });
        } else if (turnEvent.type === "answer_delta") {
          await emit({ event: "answer_delta", data: { text: turnEvent.text } });
        } else if (turnEvent.type === "allocation_saved") {
          savedRunId = await saveChatRun(scenarioId, ref, turnEvent.uri);
          await emit({
            event: "run_saved",
            data: { scenario_id: scenarioId, run_id: savedRunId },
          });
        }
      }
    }
    await emit({
      event: "completed",
      data: { run_id: savedRunId, proposal_id: null },
    });
    await db.message.update({
      where: { id: messageId },
      data: { status: "completed" },
    });
  } catch (error) {
    console.error("atlas_turn_failed", { messageId, error: String(error) });
    await emit({
      event: "failed",
      data: {
        code: "upstream_unavailable",
        message:
          "Atlas could not finish this answer. Your last saved run is unchanged.",
        retryable: true,
        request_id: messageId,
      },
    });
    await db.message.update({
      where: { id: messageId },
      data: { status: "failed" },
    });
  }
}

async function saveChatRun(scenarioId: string, ref: SessionRef, uri: string) {
  const artifact = await planningBackend().readJson<{ budget_cents: number }>(
    ref,
    uri,
  );
  const run = await recordRun({
    scenarioId,
    artifactUri: uri,
    budgetCents: artifact.budget_cents,
    expectedBase: "latest",
    source: "chat",
  });
  return run.id;
}

const TERMINAL = new Set(["completed", "failed"]);
const POLL_MS = 150;

/** Saved events after `afterId`, as SSE frames, until the terminal event. */
export function eventStream(messageId: string, afterId: number) {
  const encoder = new TextEncoder();
  let last = afterId;
  let stopped = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (!stopped) {
        const events = await db.messageEvent.findMany({
          where: { messageId, sequence: { gt: last } },
          orderBy: { sequence: "asc" },
        });
        for (const event of events) {
          last = event.sequence;
          controller.enqueue(
            encoder.encode(
              `id: ${event.sequence}\nevent: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`,
            ),
          );
          if (TERMINAL.has(event.event)) {
            controller.close();
            return;
          }
        }
        if (events.length) return;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    },
    cancel() {
      stopped = true;
    },
  });
}
