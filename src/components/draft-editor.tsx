"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  canApply,
  MAX_MESSAGE_LENGTH,
  type DraftStatus,
  type SendChannel,
} from "@/lib/draft-rules";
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
  /** The author's profile, where Bluesky shows the "Message" button. */
  profileUrl: string;
}

const channels = {
  reply: {
    label: "Public reply",
    open: "Open post to reply",
    sentAs: "a public reply",
    hint: "Replies under their post, visible to everyone.",
  },
  dm: {
    label: "Private message",
    open: "Open profile to message",
    sentAs: "a private message",
    hint: "Use the Message button on their profile. It only works if they accept messages from people they don't follow.",
  },
} satisfies Record<
  SendChannel,
  { label: string; open: string; sentAs: string; hint: string }
>;

/**
 * Where a person reviews a suggested message. The app never sends anything:
 * the reviewer picks a public reply (the default) or a private message, copies
 * the text, sends it themselves on Bluesky, then marks it as sent.
 */
export function DraftEditor({ draft, postUrl, profileUrl }: DraftEditorProps) {
  const [text, setText] = useState(draft.editedBody ?? draft.body);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [channel, setChannel] = useState<SendChannel>("reply");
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

  // "Sent" is final and only true if the reviewer really sent it on Bluesky,
  // so ask before recording it.
  function markSent() {
    const confirmed = window.confirm(
      `Did you send this message on Bluesky as ${channels[channel].sentAs}?\n\nThis can't be undone.`,
    );
    if (confirmed) run(() => markDraftSentAction(draft.id, channel));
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
      {draft.status === "approved" && (
        <fieldset className="space-y-1">
          <legend className="sr-only">How to send it</legend>
          <div className="flex gap-4 text-sm">
            {(Object.keys(channels) as SendChannel[]).map((value) => (
              <label key={value} className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name={`channel-${draft.id}`}
                  value={value}
                  checked={channel === value}
                  onChange={() => setChannel(value)}
                />
                {channels[value].label}
              </label>
            ))}
          </div>
          <p className="text-muted-foreground text-xs">{channels[channel].hint}</p>
        </fieldset>
      )}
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
              <a
                href={channel === "reply" ? postUrl : profileUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {channels[channel].open}
              </a>
            </Button>
            <Button size="sm" disabled={pending} onClick={markSent}>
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
      {draft.status === "approved" && (
        <p className="text-muted-foreground text-xs">
          The app doesn&apos;t send anything. 1. Copy the message. 2. Open Bluesky and
          send it there yourself. 3. Come back and mark it as sent.
        </p>
      )}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
