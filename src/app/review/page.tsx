import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { ReviewItemCard } from "@/components/review-item-card";
import { ShowMore } from "@/components/show-more";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import type { DraftStatus } from "@/lib/draft-rules";
import { draftStatusLabels } from "@/lib/labels";
import { countDraftsByStatus, listDrafts } from "@/server/repositories/review";

const tabs: DraftStatus[] = ["pending", "approved", "sent", "rejected"];

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Review queue</h1>
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-8 w-96 max-w-full" />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        }
      >
        <ReviewList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReviewList({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { status: requested } = await searchParams;
  const status = tabs.find((t) => t === requested) ?? "pending";

  const [counts, items] = await Promise.all([
    countDraftsByStatus(),
    listDrafts([status]),
  ]);

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm">
        {tabs.map((tab) => (
          <Link
            key={tab}
            href={`/review?status=${tab}`}
            aria-current={tab === status ? "page" : undefined}
            className={`focus-visible:ring-ring rounded-md border px-3 py-1 outline-none focus-visible:ring-2 ${
              tab === status ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            {draftStatusLabels[tab].label} ({counts[tab]})
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{draftStatusLabels[status].empty}</p>
      ) : (
        <div className="space-y-3">
          <ShowMore>
            {items.map((item) => (
              <ReviewItemCard key={item.post.id} item={item} />
            ))}
          </ShowMore>
        </div>
      )}
    </>
  );
}
