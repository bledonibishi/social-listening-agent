import { desc, eq, getTableColumns, gte, inArray, sql } from "drizzle-orm";

import { OPEN_STATUSES } from "@/lib/draft-rules";

import { getDb } from "../db";
import { drafts, searches, searchResults } from "../db/schema";
import type { Platform } from "../sources/types";

export type Search = typeof searches.$inferSelect;

export async function createSearch(input: {
  keywords: string[];
  platforms: Platform[];
}): Promise<Search> {
  const [search] = await getDb()
    .insert(searches)
    .values({ ...input, status: "running" })
    .returning();
  return search;
}

/**
 * Marks a search as finished. `failed` means nothing could be searched; a
 * `warning` keeps it completed but records what was missed (some keywords
 * failed), so the page can say the results are incomplete.
 */
export async function completeSearch(
  id: string,
  outcome: { failed?: string; warning?: string } = {},
): Promise<void> {
  await getDb()
    .update(searches)
    .set({
      status: outcome.failed ? "failed" : "completed",
      error: outcome.failed ?? outcome.warning ?? null,
      completedAt: new Date(),
    })
    .where(eq(searches.id, id));
}

export async function getSearch(id: string): Promise<Search | undefined> {
  const [search] = await getDb().select().from(searches).where(eq(searches.id, id));
  return search;
}

export type SearchListItem = Search & { postCount: number; contactCount: number };

/** The most recent searches, with how many posts each found and how many to contact. */
export async function listRecentSearches(limit: number): Promise<SearchListItem[]> {
  // Joins rather than correlated subqueries: with one table in FROM, Drizzle
  // writes columns without the table name, so a subquery's "id" would silently
  // resolve to the inner table's id.
  return getDb()
    .select({
      ...getTableColumns(searches),
      postCount: sql<number>`count(${searchResults.postId})::int`,
      // "To contact" = messages someone still has to act on (OPEN_STATUSES),
      // the same definition as the search page. Includes condolence messages.
      contactCount: sql<number>`count(${drafts.id}) filter (where ${inArray(drafts.status, [...OPEN_STATUSES])})::int`,
    })
    .from(searches)
    .leftJoin(searchResults, eq(searchResults.searchId, searches.id))
    .leftJoin(drafts, eq(drafts.postId, searchResults.postId))
    .groupBy(searches.id)
    .orderBy(desc(searches.createdAt))
    .limit(limit);
}

/** How many searches were started since the given time, across all users. */
export async function countSearchesSince(since: Date): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(searches)
    .where(gte(searches.createdAt, since));
  return row?.count ?? 0;
}
