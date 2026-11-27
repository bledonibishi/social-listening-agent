import { desc, eq, getTableColumns, sql } from "drizzle-orm";

import { getDb } from "../db";
import { analyses, searches, searchResults } from "../db/schema";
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

export async function completeSearch(id: string, error?: string): Promise<void> {
  await getDb()
    .update(searches)
    .set({
      status: error ? "failed" : "completed",
      error: error ?? null,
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
      contactCount: sql<number>`count(${analyses.id}) filter (where ${analyses.shouldContact})::int`,
    })
    .from(searches)
    .leftJoin(searchResults, eq(searchResults.searchId, searches.id))
    .leftJoin(analyses, eq(analyses.postId, searchResults.postId))
    .groupBy(searches.id)
    .orderBy(desc(searches.createdAt))
    .limit(limit);
}
