import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { SearchForm } from "@/components/search-form";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/labels";
import { listRecentSearches } from "@/server/repositories/searches";

export default function Home() {
  return (
    <>
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Who is sharing a big life moment?
        </h1>
        <SearchForm />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent searches</h2>
        <Suspense
          fallback={
            <div className="space-y-2">
              <Skeleton className="h-9" />
              <Skeleton className="h-11" />
              <Skeleton className="h-11" />
            </div>
          }
        >
          <RecentSearches />
        </Suspense>
      </section>
    </>
  );
}

async function RecentSearches() {
  // Read fresh data on every request instead of at build time.
  await connection();
  const searches = await listRecentSearches(10);

  if (searches.length === 0) {
    return <p className="text-muted-foreground text-sm">No searches yet.</p>;
  }

  return (
    <div className="overflow-hidden rounded-lg border text-sm">
      <div className="bg-muted/50 text-muted-foreground grid grid-cols-[1fr_4rem_5.5rem_6rem] gap-3 px-4 py-2 text-xs font-medium">
        <span>Search</span>
        <span className="text-right">Posts</span>
        <span className="text-right">To contact</span>
        <span className="text-right">Date</span>
      </div>
      <ul className="divide-y border-t">
        {searches.map((search) => (
          <li key={search.id}>
            <Link
              href={`/searches/${search.id}`}
              className="hover:bg-muted/50 grid grid-cols-[1fr_4rem_5.5rem_6rem] items-center gap-3 px-4 py-3"
            >
              <span className="flex items-center gap-2 truncate font-medium">
                {search.keywords.join(", ")}
                {search.status === "failed" && (
                  <Badge variant="destructive">Failed</Badge>
                )}
              </span>
              <span className="text-muted-foreground text-right tabular-nums">
                {search.postCount}
              </span>
              <span className="text-right">
                {search.contactCount > 0 ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 tabular-nums dark:bg-amber-950 dark:text-amber-200">
                    {search.contactCount}
                  </span>
                ) : (
                  <span className="text-muted-foreground tabular-nums">0</span>
                )}
              </span>
              <span className="text-muted-foreground text-right text-xs">
                {formatDate(search.createdAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
