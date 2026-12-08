/**
 * The fixture backend: Atlas's planning operations on recorded data
 * (fixtures/atlas), saving artifacts locally in the agent's layout. It stands
 * in for Agent Runtime until PLAN.md 4f and stays for the e2e suite.
 */
import { randomUUID } from "node:crypto";
import discoveryFixture from "@/fixtures/atlas/discovery.json";
import mapFixture from "@/fixtures/atlas/map.json";
import { upstreamUnavailable } from "@/lib/api-error";
import type {
  AllocationArtifact,
  DiscoveryArtifact,
  ProposalArtifact,
} from "@/lib/backend/artifacts";
import { allocate } from "@/lib/backend/fixture/allocate";
import {
  readArtifact,
  readSessionState,
  saveArtifact,
  saveJson,
  updateSessionState,
} from "@/lib/backend/fixture/artifact-store";
import { fixtureTurn } from "@/lib/backend/fixture/atlas-script";
import { auditFundedCohort } from "@/lib/backend/fixture/audit";
import { activeFault } from "@/lib/backend/fixture/faults";
import { renderMemo } from "@/lib/backend/fixture/memo";
import type { PlanningBackend, SessionRef } from "@/lib/backend/types";
import type { MapData } from "@/lib/contract/types";

const encode = (text: string) => new TextEncoder().encode(text);

async function readJson<T>(ref: SessionRef, uri: string): Promise<T> {
  const { bytes } = await readArtifact(ref, uri);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function allocateRun(
  ref: SessionRef,
  discoveryUri: string,
  budgetCents: number,
) {
  const discovery = await readJson<DiscoveryArtifact>(ref, discoveryUri);
  const result = allocate(discovery.rows, budgetCents);
  const funded = [
    ...new Set(
      result.rows.filter((r) => r.status === "funded").map((r) => r.geoid),
    ),
  ].sort();
  const run: AllocationArtifact = {
    ...result,
    schema_version: 1,
    data_mode: "fixture",
    equity_audit: auditFundedCohort(funded),
    discovery_uri: discoveryUri,
    snapshot_id: discovery.snapshot_id,
  };
  const uri = await saveJson(ref, "allocation", run);
  await updateSessionState(ref, { last_allocation_uri: uri });
  return uri;
}

async function discoveryUri(ref: SessionRef) {
  const state = await readSessionState(ref);
  if (!state.last_discovery_uri)
    throw upstreamUnavailable("Discovery has not run.");
  return state.last_discovery_uri;
}

export const fixtureBackend: PlanningBackend = {
  dataMode: "fixture",

  async createSession(userId) {
    return { userId, sessionId: randomUUID() };
  },

  async discover(ref) {
    const uri = await saveJson(ref, "discovery", discoveryFixture);
    await updateSessionState(ref, { last_discovery_uri: uri });
    return uri;
  },

  async allocate(ref, discoveryUri, budgetCents) {
    if ((await activeFault()) === "allocate") {
      throw upstreamUnavailable(
        "Allocation is unavailable. Try again shortly.",
      );
    }
    return allocateRun(ref, discoveryUri, budgetCents);
  },

  async draftMemo(ref, allocationUri) {
    const run = await readJson<AllocationArtifact>(ref, allocationUri);
    const evidence = await readJson<DiscoveryArtifact>(ref, run.discovery_uri);
    const { proposal, pdf, csv } = renderMemo(run, evidence, allocationUri);
    const pdfUri = await saveArtifact(ref, "proposal_pdf", pdf, "pdf");
    const csvUri = await saveArtifact(ref, "proposal_csv", encode(csv), "csv");
    const draft: ProposalArtifact = {
      ...proposal,
      pdf_uri: pdfUri,
      csv_uri: csvUri,
    };
    const proposalUri = await saveJson(ref, "proposal", draft);
    await updateSessionState(ref, { last_proposal_uri: proposalUri });
    return { proposalUri, pdfUri, csvUri };
  },

  // Same record as operator.approve_proposal, including its demo target.
  async approve(ref, proposalUri) {
    const proposal = await readJson<ProposalArtifact>(ref, proposalUri);
    return saveJson(ref, "approval", {
      proposal_uri: proposalUri,
      allocation_uri: proposal.allocation_uri,
      adoption_target_share: 0.8,
      adoption_baseline_share: null,
      target_version: "demo-v1",
    });
  },

  readJson,

  async readFile(ref, uri) {
    const { manifest, bytes } = await readArtifact(ref, uri);
    return { bytes, contentType: manifest.content_type };
  },

  streamTurn(ref, text, context) {
    const operations = { allocate: allocateRun, readJson, discoveryUri };
    // Read the cookie now, while the request is still in scope.
    const fail = activeFault().then((fault) => fault === "turn");
    return (async function* () {
      yield* fixtureTurn(ref, text, context, operations, await fail);
    })();
  },

  async mapData() {
    return mapFixture as MapData;
  },
};
