/**
 * Translates Agent Runtime (ADK) events into the adapter's turn events. Reads
 * events the way scripts/run_scenario.py does: snake_case or camelCase keys,
 * Atlas's text only, and saved artifacts from the session state delta rather
 * than from the answer's Markdown.
 */

type Part = {
  text?: string;
  thought?: boolean;
  function_call?: { name?: string };
  functionCall?: { name?: string };
};

export interface AdkEvent {
  author?: string;
  partial?: boolean;
  content?: { parts?: Part[] };
  actions?: {
    state_delta?: Record<string, unknown>;
    stateDelta?: Record<string, unknown>;
  };
  error_message?: string;
  errorMessage?: string;
}

export type TurnEvent =
  | { type: "specialist_started"; specialist: string }
  | { type: "answer_delta"; text: string }
  | { type: "allocation_saved"; uri: string }
  | { type: "proposal_saved"; uri: string }
  | { type: "error"; message: string };

const SPECIALISTS = new Set([
  "discovery",
  "allocation",
  "proposal",
  "evaluation",
]);

/**
 * Returns a translator for one turn. It keeps one fact between events: once
 * Atlas has streamed partial text, the final aggregated event repeats it and
 * is skipped.
 */
export function createTranslator() {
  let streamedPartials = false;

  return function translate(event: AdkEvent): TurnEvent[] {
    const error = event.error_message ?? event.errorMessage;
    if (error) return [{ type: "error", message: error }];

    const out: TurnEvent[] = [];
    for (const part of event.content?.parts ?? []) {
      const call = part.function_call ?? part.functionCall;
      if (call?.name && SPECIALISTS.has(call.name)) {
        out.push({ type: "specialist_started", specialist: call.name });
      }
      if (part.text && !part.thought && event.author === "atlas") {
        if (event.partial) streamedPartials = true;
        if (event.partial || !streamedPartials) {
          out.push({ type: "answer_delta", text: part.text });
        }
      }
    }

    const state = event.actions?.state_delta ?? event.actions?.stateDelta ?? {};
    const allocation = state.last_allocation_uri;
    if (typeof allocation === "string") {
      out.push({ type: "allocation_saved", uri: allocation });
    }
    const proposal = state.last_proposal_uri;
    if (typeof proposal === "string") {
      out.push({ type: "proposal_saved", uri: proposal });
    }
    return out;
  };
}
