import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { hasAccess } from "@/server/access/require-access";
import { countDraftsByStatus } from "@/server/repositories/review";

const navLink =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2";

export function SiteHeader() {
  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-3xl items-center gap-6 px-4 py-3 text-sm">
        <Link
          href="/"
          className="focus-visible:ring-ring rounded-sm font-semibold outline-none focus-visible:ring-2"
        >
          Social Listening Agent
        </Link>
        <Link href="/" className={navLink}>
          Search
        </Link>
        <Link href="/review" className={`${navLink} flex items-center gap-1.5`}>
          Review queue
          <Suspense fallback={null}>
            <WaitingCount />
          </Suspense>
        </Link>
        <span className="text-muted-foreground ml-auto hidden text-xs sm:inline">
          Nothing is sent automatically
        </span>
      </nav>
    </header>
  );
}

/** Messages still waiting on a person: to review, or approved but not sent. */
async function WaitingCount() {
  // Live data: render on every request, never ahead of time.
  await connection();
  // The header is also on the login page; don't show data to logged-out visitors.
  if (!(await hasAccess())) return null;
  const counts = await countDraftsByStatus();
  const waiting = counts.pending + counts.approved;
  if (waiting === 0) return null;
  return (
    <span className="rounded-full bg-amber-100 px-1.5 text-xs font-medium text-amber-900 tabular-nums dark:bg-amber-950 dark:text-amber-200">
      {waiting}
    </span>
  );
}
