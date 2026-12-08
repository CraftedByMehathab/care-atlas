/**
 * Board memos for Evaluate: drafted from one saved run, exported as PDF and
 * CSV, and frozen by an explicit approval.
 */
import { conflict, invalidInput, notFound } from "@/lib/api-error";
import { planningBackend } from "@/lib/backend";
import type { ProposalArtifact } from "@/lib/backend/artifacts";
import type { ApprovalEvent, Proposal } from "@/lib/contract/types";
import { db } from "@/lib/db";
import { formatUsd } from "@/lib/money";
import { evidenceRefs } from "@/lib/planning/present";
import { ownedRun } from "@/lib/planning/runs";
import { sessionRef } from "@/lib/planning/scenarios";

const withOwner = {
  run: { include: { scenario: true } },
  approval: true,
} as const;

async function ownedProposal(userId: string, proposalId: string) {
  const proposal = await db.proposal.findFirst({
    where: { id: proposalId, run: { scenario: { userId } } },
    include: withOwner,
  });
  if (!proposal) throw notFound("The memo");
  return proposal;
}

type ProposalRecord = Awaited<ReturnType<typeof ownedProposal>>;

async function present(proposal: ProposalRecord): Promise<Proposal> {
  const ref = sessionRef(proposal.run.scenario);
  const draft = await planningBackend().readJson<ProposalArtifact>(
    ref,
    proposal.proposalUri,
  );
  const name = `careatlas-memo-run-${proposal.run.sequence}-v${proposal.version}`;
  return {
    proposal_id: proposal.id,
    version: proposal.version,
    run_id: proposal.runId,
    draft_text:
      `Draft board memo for run ${proposal.run.sequence} at a budget of ${formatUsd(draft.budget_cents)}. ` +
      `Proposed wireline subsidies cover ${draft.funded_wireline_bsls.toLocaleString("en-US")} modeled serviceable locations ` +
      `for ${formatUsd(draft.chart_cents["Proposed spending"])}, leaving ${formatUsd(draft.chart_cents["Remaining budget"])}. ` +
      `Up to ${draft.conditional_tablet_upper_bound.toLocaleString("en-US")} tablet kits remain conditional on coverage and eligibility. ` +
      "Unit prices are demo assumptions.",
    evidence_refs: evidenceRefs(draft.sources),
    artifacts: [
      {
        artifact_id: `${proposal.id}-pdf`,
        kind: "proposal_pdf",
        content_type: "application/pdf",
        filename: `${name}.pdf`,
      },
      {
        artifact_id: `${proposal.id}-csv`,
        kind: "proposal_csv",
        content_type: "text/csv",
        filename: `${name}.csv`,
      },
    ],
    approval_event_id: proposal.approval?.id ?? null,
    approved_at: proposal.approval?.createdAt.toISOString() ?? null,
  };
}

export const getProposal = async (userId: string, proposalId: string) =>
  present(await ownedProposal(userId, proposalId));

export async function draftProposal(userId: string, runId: string) {
  const run = await ownedRun(userId, runId);
  const approved = await db.approval.findFirst({ where: { runId } });
  if (approved) throw conflict("This run's memo is approved and frozen.");
  const uris = await planningBackend().draftMemo(
    sessionRef(run.scenario),
    run.artifactUri,
  );
  const versions = await db.proposal.count({ where: { runId } });
  const created = await db.proposal.create({
    data: { runId, version: versions + 1, ...uris },
    include: withOwner,
  });
  return present(created);
}

export async function approveProposal(
  userId: string,
  proposalId: string,
  input: { run_id: unknown; version: unknown },
): Promise<ApprovalEvent> {
  const proposal = await ownedProposal(userId, proposalId);
  if (input.run_id !== proposal.runId || input.version !== proposal.version) {
    throw invalidInput("run_id and version must name this memo.");
  }
  if (proposal.approval) throw conflict("This memo is already approved.");
  const approvalUri = await planningBackend().approve(
    sessionRef(proposal.run.scenario),
    proposal.proposalUri,
  );
  const approval = await db.approval.create({
    data: {
      proposalId,
      runId: proposal.runId,
      version: proposal.version,
      approvalUri,
      userId,
    },
  });
  return {
    approval_event_id: approval.id,
    proposal_id: proposalId,
    version: approval.version,
    run_id: approval.runId,
  };
}

/** The PDF or CSV of a memo, after checking the caller owns its run. */
export async function memoFile(userId: string, artifactId: string) {
  const match = /^(.+)-(pdf|csv)$/.exec(artifactId);
  if (!match) throw notFound("The file");
  const proposal = await ownedProposal(userId, match[1]).catch(() => {
    throw notFound("The file");
  });
  const presented = await present(proposal);
  const meta = presented.artifacts.find((a) => a.artifact_id === artifactId)!;
  const uri = match[2] === "pdf" ? proposal.pdfUri : proposal.csvUri;
  const file = await planningBackend().readFile(
    sessionRef(proposal.run.scenario),
    uri,
  );
  return { ...file, filename: meta.filename };
}
