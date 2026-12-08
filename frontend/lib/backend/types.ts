/**
 * The boundary between the adapter and Atlas. Two implementations: `fixture`
 * (recorded data, local artifacts) and `live` (Agent Runtime and the GIS
 * server, PLAN.md 4f). Route handlers never call a backend directly; they go
 * through lib/planning.
 */
import type { MapData } from "@/lib/contract/types";
import type { AdkEvent } from "@/lib/event-translation";

/** The Atlas session a scenario owns. Artifacts are scoped to this pair. */
export interface SessionRef {
  userId: string;
  sessionId: string;
}

/** What the planner is looking at, sent with each chat turn (PLAN.md 4.0, item 2). */
export interface TurnContext {
  allocationUri: string | null;
  geoid: string | null;
}

export interface MemoUris {
  proposalUri: string;
  pdfUri: string;
  csvUri: string;
}

export interface ArtifactFile {
  bytes: Uint8Array;
  contentType: string;
}

/**
 * The planning operations. Each is deterministic and runs in the scenario's
 * session scope, updating the same session state as Atlas's tools, so chat
 * and the budget control always build on the same latest run.
 * Failures that may pass on retry throw `upstreamUnavailable`.
 */
export interface PlanningBackend {
  readonly dataMode: "fixture" | "live";
  createSession(userId: string): Promise<SessionRef>;
  discover(ref: SessionRef): Promise<string>;
  allocate(
    ref: SessionRef,
    discoveryUri: string,
    budgetCents: number,
  ): Promise<string>;
  draftMemo(ref: SessionRef, allocationUri: string): Promise<MemoUris>;
  approve(ref: SessionRef, proposalUri: string): Promise<string>;
  readJson<T>(ref: SessionRef, uri: string): Promise<T>;
  readFile(ref: SessionRef, uri: string): Promise<ArtifactFile>;
  /** One Atlas turn as ADK events. Errors before the first event throw. */
  streamTurn(
    ref: SessionRef,
    text: string,
    context: TurnContext,
  ): AsyncIterable<AdkEvent>;
  mapData(): Promise<MapData>;
}
