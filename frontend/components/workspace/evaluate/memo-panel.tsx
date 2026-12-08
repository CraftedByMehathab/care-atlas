"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/workspace/load-error";
import { ApiClientError, newKey, postJson } from "@/lib/client/api";
import { useResource } from "@/lib/client/use-resource";
import type { ApprovalEvent, Proposal } from "@/lib/contract/types";

/** The board memo for one run: draft it, download it, and approve it explicitly. */
export function MemoPanel({
  runId,
  sequence,
  proposalId,
  onChanged,
}: {
  runId: string;
  sequence: number;
  proposalId: string | null;
  onChanged: () => void;
}) {
  const memo = useResource<Proposal>(
    proposalId ? `/proposals/${proposalId}` : null,
  );
  const [keys] = useState(() => ({ draft: newKey(), approve: newKey() }));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setConfirming(false);
      onChanged();
      memo.reload();
    } catch (caught) {
      setError(caught as ApiClientError);
    } finally {
      setBusy(false);
    }
  }

  const draft = () =>
    act(() => postJson<Proposal>(`/runs/${runId}/proposals`, {}, keys.draft));
  const approve = (p: Proposal) =>
    act(() =>
      postJson<ApprovalEvent>(
        `/proposals/${p.proposal_id}/approvals`,
        { run_id: runId, version: p.version },
        keys.approve,
      ),
    );
  const current = memo.data;

  return (
    <section
      aria-labelledby="memo-title"
      className="flex flex-col gap-3 rounded-lg bg-card p-5"
    >
      <h2 id="memo-title" className="font-medium">
        Board memo, run {sequence}
      </h2>
      {!proposalId && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">
            No memo for this run yet.
          </p>
          <Button onClick={draft} disabled={busy}>
            {busy ? "Drafting" : "Draft memo"}
          </Button>
        </div>
      )}
      {current && (
        <>
          <p className="text-sm">{current.draft_text}</p>
          <p className="text-xs text-muted-foreground">
            Version {current.version}. Sources:{" "}
            {current.evidence_refs.map((r) => r.label).join("; ")}.
          </p>
          <ul className="flex flex-wrap gap-3 text-sm">
            {current.artifacts.map((file) => (
              <li key={file.artifact_id}>
                <a
                  href={`/api/v1/artifacts/${file.artifact_id}/download`}
                  download={file.filename}
                  className="rounded-sm text-citation underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Download {file.kind === "proposal_pdf" ? "PDF" : "CSV"}
                </a>
              </li>
            ))}
          </ul>
          {current.approval_event_id ? (
            <p
              role="status"
              className="text-sm font-medium text-positive"
              data-testid="memo-approved"
            >
              Approved{" "}
              {new Date(current.approved_at!).toLocaleString("en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
              . Version {current.version} and run {sequence} are frozen.
            </p>
          ) : confirming ? (
            <div className="flex flex-col items-start gap-2 rounded-md bg-muted p-3 text-sm">
              <p>
                Approve version {current.version} for run {sequence}? This
                freezes the memo and its run.
              </p>
              <div className="flex gap-2">
                <Button onClick={() => approve(current)} disabled={busy}>
                  Confirm approval
                </Button>
                <Button variant="outline" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="outline"
              className="self-start"
              onClick={() => setConfirming(true)}
            >
              Approve memo
            </Button>
          )}
        </>
      )}
      {error && <LoadError error={error} />}
    </section>
  );
}
