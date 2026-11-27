import { DraftEditor } from "@/components/draft-editor";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  formatDate,
  lifeEventLabels,
  platformLabels,
  sensitivityLabels,
} from "@/lib/labels";
import type { ReviewItem } from "@/server/repositories/review";

const statusLabels = {
  pending: "Needs review",
  approved: "Approved, not sent yet",
  rejected: "Rejected",
  sent: "Sent",
} as const;

const sentViaLabels = { reply: "Sent as reply", dm: "Sent as DM" } as const;

/** One post with the AI's analysis and, if there is one, its draft reply. */
export function ReviewItemCard({ item }: { item: ReviewItem }) {
  const { post, author, analysis, draft } = item;
  const flagged = analysis?.sensitivity === "high" && analysis.lifeEvent !== "none";

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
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
            className="text-muted-foreground ml-auto text-xs hover:underline"
          >
            View on {platformLabels[post.platform]} ↗
          </a>
        </div>
        <p className="text-sm whitespace-pre-line">{post.text}</p>
      </CardHeader>

      <CardContent className="space-y-3">
        {analysis ? (
          <div className="space-y-1">
            <div className="flex flex-wrap gap-2">
              <Badge variant={analysis.lifeEvent === "none" ? "outline" : "secondary"}>
                {lifeEventLabels[analysis.lifeEvent]}
              </Badge>
              <Badge variant="outline">Relevance {analysis.relevance}</Badge>
              <Badge
                variant={analysis.sensitivity === "high" ? "destructive" : "outline"}
              >
                {sensitivityLabels[analysis.sensitivity]}
              </Badge>
              {draft && (
                <Badge>
                  {draft.status === "sent" && draft.sentVia
                    ? sentViaLabels[draft.sentVia]
                    : statusLabels[draft.status]}
                </Badge>
              )}
            </div>
            <p className="text-muted-foreground text-xs">{analysis.reasoning}</p>
            {flagged && (
              <p className="text-xs">
                Sensitive situation: flagged for awareness only. No outreach is suggested.
              </p>
            )}
          </div>
        ) : post.lastAnalysisError ? (
          <p className="text-destructive text-xs">
            Analysis failed ({post.analysisAttempts}{" "}
            {post.analysisAttempts === 1 ? "attempt" : "attempts"}):{" "}
            {post.lastAnalysisError}
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">Waiting for analysis…</p>
        )}

        {draft && (
          <DraftEditor
            draft={draft}
            postUrl={post.url}
            profileUrl={author.profileUrl ?? post.url}
          />
        )}
      </CardContent>
    </Card>
  );
}
