"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  canApply,
  draftWarnings,
  MAX_MESSAGE_LENGTH,
  type DraftAction,
  type DraftStatus,
  messageToSend,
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Which action is running, so only that button shows a spinner.
  const [busy, setBusy] = useState<DraftAction | null>(null);
  // Stays true until the server action finishes and the page has re-rendered
  // with the new status.
  const [pending, startTransition] = useTransition();

  const editable = draft.status === "pending";
  // Local edits only matter while reviewing. After that, show what was saved,
  // even if this tab still holds edits from before another reviewer acted.
  const shown = editable ? text : messageToSend(draft);
  const tooLong = shown.trim().length > MAX_MESSAGE_LENGTH;
  const warnings = draftWarnings(shown);
  const loading = (action: DraftAction) => pending && busy === action;

  function run(
    action: DraftAction,
    call: () => Promise<DraftResult>,
    onSuccess?: () => void,
  ) {
    setError(null);
    setBusy(action);
    startTransition(async () => {
      try {
        const result = await call();
        if (result.ok) onSuccess?.();
        else setError(result.error);
      } catch {
        // Network failure or an expired login: show it here instead of
        // replacing the page with an error screen.
        setError("Couldn't save. Check your connection, refresh the page and try again.");
      }
    });
  }

  // "Sent" is final and only true if the reviewer really sent it on Bluesky,
  // so the modal asks first and stays open until the save has worked.
  function confirmSent() {
    run(
      "markSent",
      () => markDraftSentAction(draft.id, channel),
      () => setConfirmOpen(false),
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The browser can block clipboard access.
      setError("Couldn't copy automatically. Select the text and copy it yourself.");
    }
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={shown}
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
          {shown.trim().length} / {MAX_MESSAGE_LENGTH}
          {draft.editedBody && !editable && " · edited by reviewer"}
        </span>

        {canApply("approve", draft.status) && (
          <Button
            size="sm"
            disabled={pending || tooLong}
            onClick={() => run("approve", () => approveDraftAction(draft.id, text))}
          >
            <Busy loading={loading("approve")} label="Approving…">
              Approve
            </Busy>
          </Button>
        )}
        {canApply("reject", draft.status) && (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run("reject", () => rejectDraftAction(draft.id))}
          >
            <Busy loading={loading("reject")} label="Saving…">
              Don&apos;t contact
            </Busy>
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
            <Button size="sm" disabled={pending} onClick={() => setConfirmOpen(true)}>
              Mark as sent
            </Button>
          </>
        )}
        {canApply("reopen", draft.status) && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run("reopen", () => reopenDraftAction(draft.id))}
          >
            <Busy loading={loading("reopen")} label="Moving back…">
              Back to pending
            </Busy>
          </Button>
        )}
      </div>
      {draft.status === "approved" && (
        <p className="text-muted-foreground text-xs">
          The app doesn&apos;t send anything. 1. Copy the message. 2. Open Bluesky and
          send it there yourself. 3. Come back and mark it as sent.
        </p>
      )}
      {warnings.length > 0 && draft.status !== "sent" && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Check before sending: {warnings.join(" · ")}
        </p>
      )}
      {error && !confirmOpen && <p className="text-destructive text-sm">{error}</p>}

      <AlertDialog
        open={confirmOpen}
        // Don't let Escape or a click outside close it mid-save.
        onOpenChange={(open) => {
          if (!pending) {
            setConfirmOpen(open);
            setError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark this message as sent?</AlertDialogTitle>
            <AlertDialogDescription>
              Only confirm if you have already sent it on Bluesky as{" "}
              <span className="text-foreground font-medium">
                {channels[channel].sentAs}
              </span>
              . The app doesn&apos;t send anything, and this can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <blockquote className="bg-muted text-muted-foreground line-clamp-4 rounded-md p-3 text-sm whitespace-pre-line">
            {shown.trim()}
          </blockquote>
          {error && <p className="text-destructive text-sm">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Not yet</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(e) => {
                // Keep the modal open until the save finishes.
                e.preventDefault();
                confirmSent();
              }}
            >
              <Busy loading={loading("markSent")} label="Saving…">
                Yes, I sent it
              </Busy>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** A button label that turns into a spinner and a short status while loading. */
function Busy({
  loading,
  label,
  children,
}: {
  loading: boolean;
  label: string;
  children: ReactNode;
}) {
  if (!loading) return children;
  return (
    <>
      <LoaderCircle className="animate-spin" aria-hidden />
      {label}
    </>
  );
}
