import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { SearchForm } from "@/components/search-form";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/labels";
import { listRecentSearches } from "@/server/repositories/searches";

export default function Home() {
  return (
    <>
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Find people to talk to</h1>
        <p className="text-muted-foreground text-sm">
          Search public posts for life events like a new baby, a first home or a new
          business. AI picks out real personal moments and suggests a genuine reply. A
          person reviews every message and sends it themselves.
        </p>
      </section>

      <SearchForm />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent searches</h2>
        <Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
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
    <ul className="divide-y rounded-lg border">
      {searches.map((search) => (
        <li key={search.id}>
          <Link
            href={`/searches/${search.id}`}
            className="hover:bg-muted/50 flex flex-wrap items-center gap-2 px-4 py-3 text-sm"
          >
            <span className="font-medium">{search.keywords.join(", ")}</span>
            {search.status === "failed" && <Badge variant="destructive">Failed</Badge>}
            <span className="text-muted-foreground ml-auto text-xs">
              {search.postCount} {search.postCount === 1 ? "post" : "posts"} ·{" "}
              {search.contactCount} to contact · {formatDate(search.createdAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
