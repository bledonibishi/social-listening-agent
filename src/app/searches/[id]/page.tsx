import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";

import { AnalysisProgress } from "@/components/analysis-progress";
import { ReviewItemCard } from "@/components/review-item-card";
import { ShowMore } from "@/components/show-more";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { isOpen } from "@/lib/draft-rules";
import { formatDate, formatUsd } from "@/lib/labels";
import { estimateCostUsd } from "@/server/ai/cost";
import { countAnalysisProgress, getAnalysisUsage } from "@/server/repositories/posts";
import { MAX_ANALYSIS_ATTEMPTS } from "@/server/services/analysis";
import { getSearchResults } from "@/server/repositories/review";
import { getSearch } from "@/server/repositories/searches";

export default function SearchPage({ params }: PageProps<"/searches/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      }
    >
      <SearchView params={params} />
    </Suspense>
  );
}

async function SearchView({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const search = await getSearch(id);
  if (!search) notFound();

  const [progress, items, usage] = await Promise.all([
    countAnalysisProgress(id, MAX_ANALYSIS_ATTEMPTS),
    getSearchResults(id),
    getAnalysisUsage(id),
  ]);
  // Estimated AI cost of this search's analyses. Rows saved before token
  // tracking, or from a model without a known price, aren't counted.
  const tracked = usage.reduce((n, row) => n + row.tracked, 0);
  const costUsd = usage.reduce(
    (sum, row) => sum + (estimateCostUsd(row, row.model) ?? 0),
    0,
  );
  const remaining = progress.total - progress.analyzed - progress.gaveUp;
  // Four groups: messages someone still has to act on; real life events too
  // sensitive for an automatic message, where a person decides; messages that
  // are done (sent or set aside); and everything else.
  const toContact = items.filter((item) => item.draft && isOpen(item.draft.status));
  const done = items.filter((item) => item.draft && !isOpen(item.draft.status));
  const sensitive = items.filter(
    (item) =>
      !item.draft &&
      item.analysis?.sensitivity === "high" &&
      item.analysis.lifeEvent !== "none",
  );
  const others = items.filter((item) => !item.draft && !sensitive.includes(item));

  return (
    <>
      <section className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {search.keywords.join(", ")}
        </h1>
        <p className="text-muted-foreground text-sm">
          {formatDate(search.createdAt)} · {items.length}{" "}
          {items.length === 1 ? "post" : "posts"} found · {toContact.length} to contact
          {tracked > 0 && <> · AI cost ≈ {formatUsd(costUsd)}</>}
        </p>
        {search.status === "failed" && (
          <p className="text-destructive text-sm">This search failed: {search.error}</p>
        )}
        {search.status === "completed" && search.error && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Results may be incomplete. {search.error}. Try them again later.
          </p>
        )}
      </section>

      {remaining > 0 && (
        <AnalysisProgress
          searchId={id}
          initial={{ total: progress.total, remaining, failed: 0 }}
        />
      )}
      {progress.gaveUp > 0 && (
        <p className="text-muted-foreground text-sm">
          {progress.gaveUp} post(s) could not be analyzed after {MAX_ANALYSIS_ATTEMPTS}{" "}
          attempts. The reason is shown on each one below.
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">To contact ({toContact.length})</h2>
        {toContact.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {sensitive.length > 0
              ? `No one to contact automatically. ${sensitive.length} sensitive ${sensitive.length === 1 ? "post needs" : "posts need"} your decision below.`
              : "No one to contact yet. Try different phrases: people describe their own life events in many ways."}
          </p>
        ) : (
          <ShowMore>
            {toContact.map((item) => (
              <ReviewItemCard key={item.post.id} item={item} />
            ))}
          </ShowMore>
        )}
      </section>

      {sensitive.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            Sensitive: your decision ({sensitive.length})
          </h2>
          <ShowMore>
            {sensitive.map((item) => (
              <ReviewItemCard key={item.post.id} item={item} />
            ))}
          </ShowMore>
        </section>
      )}

      {done.length > 0 && (
        <details className="space-y-3">
          <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-2">
            Done: sent or not contacting ({done.length})
          </summary>
          <div className="mt-3 space-y-3">
            <ShowMore>
              {done.map((item) => (
                <ReviewItemCard key={item.post.id} item={item} />
              ))}
            </ShowMore>
          </div>
        </details>
      )}

      {others.length > 0 && (
        <details className="space-y-3">
          <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-2">
            Not suggested for outreach ({others.length})
          </summary>
          <div className="mt-3 space-y-3">
            <ShowMore>
              {others.map((item) => (
                <ReviewItemCard key={item.post.id} item={item} />
              ))}
            </ShowMore>
          </div>
        </details>
      )}
    </>
  );
}
