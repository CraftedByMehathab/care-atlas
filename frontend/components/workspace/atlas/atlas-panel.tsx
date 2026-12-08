"use client";

import { IconChevronDown, IconMessageCircle } from "@tabler/icons-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/components/workspace/atlas/use-atlas-chat";
import { cn } from "@/lib/utils";

interface Props {
  messages: ChatMessage[];
  progress: string | null;
  busy: boolean;
  context: string;
  onSend: (text: string) => void;
}

/** Atlas beside every step: one conversation, sent with the selected run and tract. */
export function AtlasPanel({
  messages,
  progress,
  busy,
  context,
  onSend,
}: Props) {
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState("");
  const bodyId = useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.trim() || busy) return;
    onSend(draft.trim());
    setDraft("");
  }

  return (
    <aside
      aria-labelledby={`${bodyId}-title`}
      className="flex flex-col gap-3 rounded-lg bg-card p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id={`${bodyId}-title`}
          className="flex items-center gap-2 font-heading font-semibold"
        >
          <IconMessageCircle aria-hidden className="size-4" />
          Atlas
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide Atlas" : "Show Atlas"}
          <IconChevronDown
            aria-hidden
            className={cn("transition-transform", open && "rotate-180")}
          />
        </Button>
      </div>
      <div id={bodyId} hidden={!open} className="flex flex-col gap-3">
        <ol
          aria-live="polite"
          className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto"
        >
          {messages.length === 0 && (
            <li className="text-sm text-muted-foreground">
              Ask Atlas to change the budget, for example “Change the budget to
              $1.4 million”, or to explain the selected tract.
            </li>
          )}
          {messages.map((message) => (
            <li
              key={message.id}
              className={cn(
                "rounded-md px-3 py-2 text-sm whitespace-pre-wrap",
                message.role === "planner"
                  ? "self-end bg-secondary"
                  : "bg-muted",
                message.status === "failed" && "text-negative",
              )}
            >
              <span className="sr-only">
                {message.role === "planner" ? "You: " : "Atlas: "}
              </span>
              {message.text || (message.status === "streaming" ? "…" : "")}
            </li>
          ))}
        </ol>
        {progress && (
          <p role="status" className="text-sm text-muted-foreground">
            {progress}…
          </p>
        )}
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor={`${bodyId}-input`} className="text-sm font-medium">
            Message Atlas
          </label>
          <textarea
            id={`${bodyId}-input`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={4000}
            className="rounded-md bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="text-xs text-muted-foreground">Sent with {context}</p>
          <Button
            type="submit"
            disabled={busy || !draft.trim()}
            className="self-end"
          >
            {busy ? "Atlas is answering" : "Send"}
          </Button>
        </form>
      </div>
    </aside>
  );
}
