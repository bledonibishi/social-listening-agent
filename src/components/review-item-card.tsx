import { cn } from "cn";
import type { ReactNode } from "react";

import { CondolenceButton } from "@/components/condolence-button";
import { DraftEditor } from "@/components/draft-editor";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { DraftStatus, SendChannel } from "@/lib/draft-rules";
import {
  draftStatusLabels,
  formatDate,
  lifeEventLabels,
  platformLabels,
  sensitivityLabels,
} from "@/lib/labels";
import type { ReviewItem } from "@/server/repositories/review";

// Review status: where the message is in the workflow. Colored so it reads
// differently from the AI's assessment below it.
const statusStyles: Record<DraftStatus, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  approved: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  sent: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  rejected: "bg-muted text-muted-foreground",
};
const sentViaLabels: Record<SendChannel, string> = {
  reply: "Sent as public reply",
  dm: "Sent as private message",
};

const messageHeadings: Record<DraftStatus, string> = {
  pending: "Suggested message",
  approved: "Message ready to send",
  sent: "Sent message",
  rejected: "Message not used",
};

/** One post: what the person wrote, the AI's assessment, and the message. */
export function ReviewItemCard({ item }: { item: ReviewItem }) {
  const { post, author, analysis, draft } = item;
  const flagged = analysis?.sensitivity === "high" && analysis.lifeEvent !== "none";
  const grief = analysis?.lifeEvent === "losing_parent";

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <a
            href={author.profileUrl ?? post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium hover:underline"
          >
            {author.displayName ?? `@${author.handle}`}
          </a>
          <span className="text-muted-foreground">@{author.handle}</span>
          <span className="text-muted-foreground">· {formatDate(post.postedAt)}</span>
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground text-xs hover:underline"
          >
            · View on {platformLabels[post.platform]} ↗
          </a>
          {draft && (
            <span
              className={cn(
                "ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium",
                statusStyles[draft.status],
              )}
            >
              {draft.status === "sent" && draft.sentVia
                ? sentViaLabels[draft.sentVia]
                : draftStatusLabels[draft.status].label}
            </span>
          )}
        </div>
        <p className="border-l-2 pl-3 text-sm whitespace-pre-line">{post.text}</p>
      </CardHeader>

      <CardContent className="space-y-4">
        {analysis ? (
          <section className="bg-muted/50 space-y-2 rounded-md p-3">
            <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              AI assessment
            </h3>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <Field label="Life event">{lifeEventLabels[analysis.lifeEvent]}</Field>
              <Field label="Relevance">
                <span className="flex items-center gap-2">
                  <span className="bg-border h-1.5 w-16 overflow-hidden rounded-full">
                    <span
                      className="bg-foreground block h-full"
                      style={{ width: `${analysis.relevance}%` }}
                    />
                  </span>
                  {analysis.relevance}/100
                </span>
              </Field>
              <Field label="Sensitivity">
                <span
                  className={cn(analysis.sensitivity === "high" && "text-destructive")}
                >
                  {sensitivityLabels[analysis.sensitivity].replace(" sensitivity", "")}
                </span>
              </Field>
            </dl>
            <p className="text-sm">
              <span className="text-muted-foreground">Why: </span>
              {analysis.reasoning}
            </p>
            {flagged && !draft && (
              <p className="text-destructive text-xs font-medium">
                {grief
                  ? "Grief: no message is suggested automatically."
                  : "Sensitive situation: no outreach is suggested."}
              </p>
            )}
          </section>
        ) : post.lastAnalysisError ? (
          <p className="text-destructive text-xs">
            Analysis failed ({post.analysisAttempts}{" "}
            {post.analysisAttempts === 1 ? "attempt" : "attempts"}):{" "}
            {post.lastAnalysisError}
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">Waiting for analysis…</p>
        )}

        {grief && !draft && <CondolenceButton postId={post.id} />}

        {draft && (
          <section className="space-y-2">
            <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {grief ? "Condolence message" : messageHeadings[draft.status]}
            </h3>
            {grief && (
              // The AI's assessment above says not to contact; this explains why a
              // message exists anyway.
              <p className="text-muted-foreground text-xs">
                Written on request by a reviewer. The AI never suggests one for grief.
              </p>
            )}
            <DraftEditor
              draft={draft}
              postUrl={post.url}
              profileUrl={author.profileUrl ?? post.url}
            />
          </section>
        )}
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
