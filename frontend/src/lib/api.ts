/**
 * Browser client for the v1 application contract. Every call goes to the
 * same-origin prefix below; swap the fixture route handlers for the real
 * service without touching the components.
 */
import type {
  AllocationRun,
  ApiError,
  Approval,
  ChatEvent,
  Evaluation,
  EvidenceRef,
  EvidenceRow,
  ModelCard,
  Proposal,
  RunConstraints,
  Scenario,
} from "./types";

const PREFIX = "/api/v1";

export class ApiFailure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryable: boolean,
    public requestId: string,
  ) {
    super(message);
  }
}

let keySeq = 0;

/** One opaque key per user action; reuse it when retrying that same action. */
export const newKey = () => {
  keySeq += 1;
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `key-${keySeq}`;
};

async function call<T>(path: string, init?: { method?: string; body?: unknown; key?: string }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(PREFIX + path, {
      method: init?.method ?? "GET",
      headers: {
        ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init?.key ? { "Idempotency-Key": init.key } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiFailure(0, "network", "The server could not be reached.", true, "");
  }
  if (!res.ok) {
    const b = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiFailure(
      res.status,
      b?.error.code ?? "unknown",
      b?.error.message ?? `Request failed (${res.status}).`,
      b?.error.retryable ?? false,
      b?.error.request_id ?? "",
    );
  }
  return (await res.json()) as T;
}

export interface Methodology {
  model: ModelCard;
  rules: Record<string, string | number>;
  costs: Record<string, string | number>;
  impact: { version: string; wireline_conversion: { low: number; mid: number; high: number }; tablet_conversion: { low: number; mid: number; high: number }; distance_multiplier: { under_km: number | null; factor: number }[] };
  sources: EvidenceRef[];
  snapshot_id: string;
}

export const api = {
  createScenario: (body: { state_code: string; county_fips: string[]; budget_cents: number; source_evaluation_id?: string | null }) =>
    call<Scenario>("/scenarios", { method: "POST", body, key: newKey() }),
  createRun: (scenarioId: string, body: { budget_cents: number; base_run_id: string | null; constraints?: RunConstraints }, key: string) =>
    call<AllocationRun>(`/scenarios/${scenarioId}/runs`, { method: "POST", body, key }),
  getRun: (runId: string) => call<AllocationRun>(`/runs/${runId}`),
  getScenarioEvidence: (scenarioId: string) => call<{ scenario_id: string; rows: EvidenceRow[] }>(`/scenarios/${scenarioId}/evidence`),
  getEvidence: (runId: string) => call<{ run_id: string; rows: EvidenceRow[] }>(`/runs/${runId}/evidence`),
  createProposal: (runId: string) => call<Proposal>(`/runs/${runId}/proposals`, { method: "POST", body: {}, key: newKey() }),
  getProposal: (id: string) => call<Proposal>(`/proposals/${id}`),
  approve: (p: Proposal) =>
    call<Approval>(`/proposals/${p.proposal_id}/approvals`, { method: "POST", body: { run_id: p.run_id, version: p.version }, key: newKey() }),
  getEvaluation: (approvalId: string) => call<Evaluation>(`/approvals/${approvalId}/evaluation`),
  getMethodology: () => call<Methodology>("/model"),
  setFailNextRun: (v: boolean) => call<{ fail_next_run: boolean }>("/fixture-controls", { method: "POST", body: { fail_next_run: v } }),
};

/** Sends a message to Atlas and yields the stream's events in order. */
export async function* streamAtlas(
  sessionId: string,
  body: { text: string; scenario_id: string; base_run_id: string | null; selected_geoid: string | null },
): AsyncGenerator<ChatEvent> {
  const res = await fetch(`${PREFIX}/sessions/${sessionId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": newKey(), Accept: "text/event-stream" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const b = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiFailure(res.status, b?.error.code ?? "unknown", b?.error.message ?? "Atlas could not be reached.", b?.error.retryable ?? true, b?.error.request_id ?? "");
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = frame.match(/^event: (.+)$/m)?.[1];
      const data = frame.match(/^data: (.+)$/m)?.[1];
      if (ev && data) yield { event: ev, data: JSON.parse(data) } as ChatEvent;
    }
  }
}
