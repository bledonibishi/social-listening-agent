import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";

import { AnalysisProgress } from "@/components/analysis-progress";
import { ReviewItemCard } from "@/components/review-item-card";
import { formatDate } from "@/lib/labels";
import { countAnalysisProgress } from "@/server/repositories/posts";
import { MAX_ANALYSIS_ATTEMPTS } from "@/server/services/analysis";
import { getSearchResults } from "@/server/repositories/review";
import { getSearch } from "@/server/repositories/searches";

export default function SearchPage({ params }: PageProps<"/searches/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground text-sm">Loading search…</p>}>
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

  const [progress, items] = await Promise.all([
    countAnalysisProgress(id, MAX_ANALYSIS_ATTEMPTS),
    getSearchResults(id),
  ]);
  const remaining = progress.total - progress.analyzed - progress.gaveUp;
  const toContact = items.filter((item) => item.draft);
  const others = items.filter((item) => !item.draft);

  return (
    <>
      <section className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {search.keywords.join(", ")}
        </h1>
        <p className="text-muted-foreground text-sm">
          {formatDate(search.createdAt)} · {items.length}{" "}
          {items.length === 1 ? "post" : "posts"} found · {toContact.length} to contact
        </p>
        {search.status === "failed" && (
          <p className="text-destructive text-sm">This search failed: {search.error}</p>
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
            No one to contact yet. Try different phrases: people describe their own life
            events in many ways.
          </p>
        ) : (
          toContact.map((item) => <ReviewItemCard key={item.post.id} item={item} />)
        )}
      </section>

      {others.length > 0 && (
        <details className="space-y-3">
          <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-2">
            Not suggested for outreach ({others.length})
          </summary>
          <div className="mt-3 space-y-3">
            {others.map((item) => (
              <ReviewItemCard key={item.post.id} item={item} />
            ))}
          </div>
        </details>
      )}
    </>
  );
}
