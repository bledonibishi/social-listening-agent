import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { ReviewItemCard } from "@/components/review-item-card";
import type { DraftStatus } from "@/lib/draft-rules";
import { countDraftsByStatus, listDrafts } from "@/server/repositories/review";

const tabs: { status: DraftStatus; label: string }[] = [
  { status: "pending", label: "Needs review" },
  { status: "approved", label: "Approved" },
  { status: "sent", label: "Sent" },
  { status: "rejected", label: "Rejected" },
];

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <>
      <section className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Review queue</h1>
        <p className="text-muted-foreground text-sm">
          Approve or edit each message, then copy it, open the post and send it yourself.
          Mark it as sent afterwards.
        </p>
      </section>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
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
  const status = tabs.find((t) => t.status === requested)?.status ?? "pending";

  const [counts, items] = await Promise.all([
    countDraftsByStatus(),
    listDrafts([status]),
  ]);

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm">
        {tabs.map((tab) => (
          <Link
            key={tab.status}
            href={`/review?status=${tab.status}`}
            className={`rounded-md border px-3 py-1 ${
              tab.status === status
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted"
            }`}
          >
            {tab.label} ({counts[tab.status]})
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <ReviewItemCard key={item.post.id} item={item} />
          ))}
        </div>
      )}
    </>
  );
}
