"use client";

import { useEffect, useRef, useState } from "react";

export interface ChatMsg {
  id: number;
  role: "user" | "atlas";
  text: string;
  status?: string;
  error?: boolean;
  hintLabel?: string;
  onHint?: () => void;
}

interface Props {
  msgs: ChatMsg[];
  busy: boolean;
  context: string;
  suggestions: string[];
  onSend: (text: string) => void;
  onClose: () => void;
}

export default function Assistant(p: Props) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [p.msgs]);
  const send = (t: string) => {
    const text = t.trim();
    if (!text || p.busy) return;
    p.onSend(text);
    setDraft("");
  };
  return (
    <aside className="assistant" aria-label="Atlas planning assistant">
      <header>
        <div>
          <b>Atlas</b> <span className="tag tag-fixture" title="Replies are assembled from fixture data by keyword. No model is called in this build.">Scripted replies</span>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={p.onClose} aria-label="Collapse assistant">
          Collapse
        </button>
      </header>
      <div className="assistant-ctx" title="Atlas answers in this context">
        {p.context}
      </div>
      <div className="msgs" aria-live="polite">
        {p.msgs.length === 0 && (
          <p className="muted small">Ask about need, barriers, the allocation, equity or evaluation. You can also change the budget or tablet cap here; it uses the same calculation as the controls.</p>
        )}
        {p.msgs.map((m) => (
          <div key={m.id} className={`msg msg-${m.role} ${m.error ? "msg-error" : ""}`}>
            {m.status && <div className="msg-status">{m.status}</div>}
            {m.text && <div>{m.text}</div>}
            {m.onHint && (
              <button className="link" onClick={m.onHint}>
                {m.hintLabel}
              </button>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="suggest" aria-label="Suggested questions">
        {p.suggestions.map((s) => (
          <button key={s} className="chip" disabled={p.busy} onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <label className="sr-only" htmlFor="ask">
          Message Atlas
        </label>
        <textarea
          id="ask"
          rows={2}
          placeholder="Where should I invest $2 million to improve digital healthcare access?"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(draft);
            }
          }}
        />
        <button className="btn btn-primary btn-sm" disabled={p.busy || !draft.trim()}>
          {p.busy ? "Answering…" : "Send"}
        </button>
      </form>
    </aside>
  );
}
