"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { canApply, MAX_MESSAGE_LENGTH, type DraftStatus } from "@/lib/draft-rules";
import {
  approveDraftAction,
  markDraftSentAction,
  rejectDraftAction,
  reopenDraftAction,
} from "@/server/actions/drafts";
import type { DraftResult } from "@/server/services/drafts";

interface DraftEditorProps {
  draft: { id: string; body: string; editedBody: string | null; status: DraftStatus };
  postUrl: string;
}

/**
 * Where a person reviews a suggested message. The app never sends anything:
 * the reviewer copies the message, opens the post, sends it themselves, then
 * marks it as sent.
 */
export function DraftEditor({ draft, postUrl }: DraftEditorProps) {
  const [text, setText] = useState(draft.editedBody ?? draft.body);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const editable = draft.status === "pending";
  const tooLong = text.trim().length > MAX_MESSAGE_LENGTH;

  function run(action: () => Promise<DraftResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
    });
  }

  async function copy() {
    await navigator.clipboard.writeText(text.trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        readOnly={!editable}
        disabled={pending}
        rows={4}
        aria-label="Suggested message"
      />
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`mr-auto text-xs ${tooLong ? "text-destructive" : "text-muted-foreground"}`}
        >
          {text.trim().length} / {MAX_MESSAGE_LENGTH}
          {draft.editedBody && !editable && " · edited by reviewer"}
        </span>

        {canApply("approve", draft.status) && (
          <Button
            size="sm"
            disabled={pending || tooLong}
            onClick={() => run(() => approveDraftAction(draft.id, text))}
          >
            Approve
          </Button>
        )}
        {canApply("reject", draft.status) && (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => rejectDraftAction(draft.id))}
          >
            Reject
          </Button>
        )}
        {draft.status === "approved" && (
          <>
            <Button size="sm" variant="outline" onClick={copy}>
              {copied ? "Copied" : "Copy message"}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={postUrl} target="_blank" rel="noopener noreferrer">
                Open post
              </a>
            </Button>
            <Button
              size="sm"
              disabled={pending}
              onClick={() => run(() => markDraftSentAction(draft.id))}
            >
              Mark as sent
            </Button>
          </>
        )}
        {canApply("reopen", draft.status) && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(() => reopenDraftAction(draft.id))}
          >
            Back to pending
          </Button>
        )}
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
