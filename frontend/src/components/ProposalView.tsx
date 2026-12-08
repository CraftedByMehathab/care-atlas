"use client";

import { useState, type ReactNode } from "react";
import { usdShort } from "@/lib/format";
import type { AllocationRun, EvidenceRef, Proposal } from "@/lib/types";
import { Empty } from "./ui";

interface Props {
  run: AllocationRun | null;
  proposal: Proposal | null;
  drafting: boolean;
  error: string | null;
  onDraft: () => void;
  onApprove: () => void;
  approving: boolean;
  onEvaluate: () => void;
  onMethod: () => void;
  onPlan: () => void;
}

/** Turns "[3]" markers into buttons that reveal the cited source. */
function cited(text: string, refs: EvidenceRef[], open: (n: number) => void): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const m = part.match(/^\[(\d+)\]$/);
    if (!m) return part;
    const n = Number(m[1]);
    return (
      <button key={i} className="cite" onClick={() => open(n)} aria-label={`Citation ${n}: ${refs[n - 1]?.label ?? ""}`}>
        {n}
      </button>
    );
  });
}

export default function ProposalView(p: Props) {
  const [openRef, setOpenRef] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { run, proposal } = p;

  if (!run) {
    return (
      <Empty title="There is no plan to write up yet">
        <p>The proposal is drafted from a saved plan. Build a plan first.</p>
        <button className="btn btn-primary" onClick={p.onPlan}>
          Build the plan
        </button>
      </Empty>
    );
  }
  if (!proposal || proposal.run_id !== run.run_id) {
    return (
      <Empty title={proposal ? "The draft is for an earlier run" : "No draft for this run yet"}>
        <p>
          {proposal
            ? `${proposal.proposal_id} was drafted from ${proposal.run_id}. The current run is ${run.run_id} (${usdShort(run.budget_cents)}).`
            : `Draft a board-ready memo from ${run.run_id} (${usdShort(run.budget_cents)}). It is built from the saved run and its equity audit.`}
        </p>
        {p.error && <p className="err">{p.error}</p>}
        <button className="btn btn-primary" onClick={p.onDraft} disabled={p.drafting}>
          {p.drafting ? "Drafting…" : proposal ? "Draft for the current run" : "Draft proposal"}
        </button>
      </Empty>
    );
  }

  const approved = proposal.approval_event_id !== null;
  return (
    <div className="proposal">
      <article className="doc">
        <div className="doc-meta">
          {approved ? <span className="pill pill-funded">Approved for demo · frozen</span> : <span className="pill pill-deferred">Draft</span>}
          <span className="mono">
            {proposal.proposal_id} v{proposal.version} · {proposal.run_id} · {usdShort(run.budget_cents)}
            {run.constraints.max_tablet_tracts !== null ? ` · tablet cap ${run.constraints.max_tablet_tracts}` : ""}
          </span>
        </div>
        <h2>Digital healthcare access grant: funding recommendation</h2>
        <p className="muted">Prepared for the grant board. Covered Mississippi sample: 65 census tracts in six counties. Budget is hypothetical.</p>
        {proposal.sections.map((s) => (
          <section key={s.id}>
            <h3>{s.heading}</h3>
            {s.paragraphs.map((t, i) => (
              <p key={i}>{cited(t, proposal.evidence_refs, setOpenRef)}</p>
            ))}
            {s.bullets && s.bullets.length > 0 && (
              <ul>
                {s.bullets.map((t, i) => (
                  <li key={i}>{cited(t, proposal.evidence_refs, setOpenRef)}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>

      <aside className="doc-side">
        <section>
          <h3>Approval</h3>
          {approved ? (
            <>
              <p>
                Approved as <b>{proposal.approval_event_id}</b>. The proposal version, run, KPI baselines and targets are frozen.
              </p>
              <button className="btn btn-primary" onClick={p.onEvaluate}>
                Open Evaluate
              </button>
            </>
          ) : confirm ? (
            <>
              <p>
                This freezes {proposal.proposal_id} v{proposal.version} and {proposal.run_id}. The budget controls lock until you start a new scenario. This is a demo approval, not a real award.
              </p>
              <button className="btn btn-primary" onClick={p.onApprove} disabled={p.approving}>
                {p.approving ? "Approving…" : "Confirm approval"}
              </button>{" "}
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <p>Nothing is frozen until you approve. Drafting and chat never approve on your behalf.</p>
              <button className="btn btn-primary" onClick={() => setConfirm(true)}>
                Approve demo proposal
              </button>
            </>
          )}
          {p.error && <p className="err">{p.error}</p>}
        </section>
        <section>
          <h3>Outstanding verification</h3>
          <ul className="checks">
            {proposal.outstanding_verification.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </section>
        <section>
          <h3>Citations and assumptions</h3>
          <ol className="refs">
            {proposal.evidence_refs.map((r, i) => (
              <li key={r.id} className={openRef === i + 1 ? "open" : ""}>
                <button onClick={() => setOpenRef(openRef === i + 1 ? null : i + 1)} aria-expanded={openRef === i + 1}>
                  {r.label}
                </button>
                {openRef === i + 1 && <div className="muted small">Source: {r.source}</div>}
              </li>
            ))}
          </ol>
          <button className="btn btn-sm btn-ghost" onClick={p.onMethod}>
            Open methodology
          </button>
        </section>
      </aside>
    </div>
  );
}
