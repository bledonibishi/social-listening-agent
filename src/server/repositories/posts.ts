import { and, eq, isNull, lt, sql } from "drizzle-orm";

import { getDb } from "../db";
import { analyses, authors, posts, searchResults } from "../db/schema";
import type { NormalizedPost } from "../sources/types";

export interface FoundPost {
  post: NormalizedPost;
  matchedKeyword: string;
}

/**
 * Saves the posts a search found and links them to the search.
 *
 * Authors and posts are upserted, so a post that an earlier search already
 * found is reused (and keeps its analysis) instead of being duplicated.
 * Expects `found` to have no duplicate posts.
 */
export async function saveFoundPosts(
  searchId: string,
  found: FoundPost[],
): Promise<void> {
  if (found.length === 0) return;

  await getDb().transaction(async (tx) => {
    // 1. Authors: one row per (platform, handle). Keep the latest display name.
    const uniqueAuthors = new Map(
      found.map(({ post }) => [`${post.platform}:${post.author.handle}`, post]),
    );
    const authorRows = await tx
      .insert(authors)
      .values(
        [...uniqueAuthors.values()].map((post) => ({
          platform: post.platform,
          handle: post.author.handle,
          displayName: post.author.displayName,
          profileUrl: post.author.profileUrl,
        })),
      )
      .onConflictDoUpdate({
        target: [authors.platform, authors.handle],
        set: {
          displayName: sql`excluded.display_name`,
          profileUrl: sql`excluded.profile_url`,
        },
      })
      .returning({ id: authors.id, platform: authors.platform, handle: authors.handle });
    const authorIds = new Map(authorRows.map((a) => [`${a.platform}:${a.handle}`, a.id]));

    // 2. Posts: insert new ones; for existing ones just refresh fetched_at.
    //    Either way we get the id back for linking.
    const postRows = await tx
      .insert(posts)
      .values(
        found.map(({ post }) => ({
          platform: post.platform,
          externalId: post.externalId,
          authorId: authorIds.get(`${post.platform}:${post.author.handle}`)!,
          url: post.url,
          text: post.text,
          postedAt: post.postedAt,
          raw: post.raw,
        })),
      )
      .onConflictDoUpdate({
        target: [posts.platform, posts.externalId],
        set: { fetchedAt: sql`now()` },
      })
      .returning({
        id: posts.id,
        platform: posts.platform,
        externalId: posts.externalId,
      });
    const postIds = new Map(postRows.map((p) => [`${p.platform}:${p.externalId}`, p.id]));

    // 3. Link every post to this search, remembering which keyword found it.
    await tx
      .insert(searchResults)
      .values(
        found.map(({ post, matchedKeyword }) => ({
          searchId,
          postId: postIds.get(`${post.platform}:${post.externalId}`)!,
          matchedKeyword,
        })),
      )
      .onConflictDoNothing();
  });
}

export type StoredPost = typeof posts.$inferSelect & {
  author: { handle: string; displayName: string | null; profileUrl: string | null };
};

/** Posts found by a search that haven't been analyzed yet and haven't failed too often. */
export async function findUnanalyzedPosts(
  searchId: string,
  limit: number,
  maxAttempts: number,
): Promise<StoredPost[]> {
  const rows = await getDb()
    .select({ post: posts, author: authors })
    .from(searchResults)
    .innerJoin(posts, eq(posts.id, searchResults.postId))
    .innerJoin(authors, eq(authors.id, posts.authorId))
    .leftJoin(analyses, eq(analyses.postId, posts.id))
    .where(
      and(
        eq(searchResults.searchId, searchId),
        isNull(analyses.id),
        lt(posts.analysisAttempts, maxAttempts),
      ),
    )
    .orderBy(posts.postedAt)
    .limit(limit);

  return rows.map(({ post, author }) => ({
    ...post,
    author: {
      handle: author.handle,
      displayName: author.displayName,
      profileUrl: author.profileUrl,
    },
  }));
}

export interface AnalysisProgress {
  total: number;
  analyzed: number;
  /** Not analyzed and out of attempts: skipped for good. */
  gaveUp: number;
}

/** How many of a search's posts are analyzed, skipped after failing, or still to do. */
export async function countAnalysisProgress(
  searchId: string,
  maxAttempts: number,
): Promise<AnalysisProgress> {
  const [row] = await getDb()
    .select({
      total: sql<number>`count(*)::int`,
      analyzed: sql<number>`count(${analyses.id})::int`,
      gaveUp: sql<number>`count(*) filter (where ${analyses.id} is null and ${posts.analysisAttempts} >= ${maxAttempts})::int`,
    })
    .from(searchResults)
    .innerJoin(posts, eq(posts.id, searchResults.postId))
    .leftJoin(analyses, eq(analyses.postId, searchResults.postId))
    .where(eq(searchResults.searchId, searchId));
  return row ?? { total: 0, analyzed: 0, gaveUp: 0 };
}

/** Records a failed analysis attempt and why it failed. */
export async function recordAnalysisFailure(
  postId: string,
  error: string,
): Promise<void> {
  await getDb()
    .update(posts)
    .set({
      analysisAttempts: sql`${posts.analysisAttempts} + 1`,
      lastAnalysisError: error.slice(0, 500),
    })
    .where(eq(posts.id, postId));
}

/** Token usage of a search's analyses, per model, to estimate what it cost. */
export async function getAnalysisUsage(searchId: string) {
  return getDb()
    .select({
      model: analyses.model,
      inputTokens: sql<number>`coalesce(sum(${analyses.inputTokens}), 0)::int`,
      outputTokens: sql<number>`coalesce(sum(${analyses.outputTokens}), 0)::int`,
      cacheWriteTokens: sql<number>`coalesce(sum(${analyses.cacheWriteTokens}), 0)::int`,
      cacheReadTokens: sql<number>`coalesce(sum(${analyses.cacheReadTokens}), 0)::int`,
      tracked: sql<number>`count(${analyses.inputTokens})::int`,
    })
    .from(searchResults)
    .innerJoin(analyses, eq(analyses.postId, searchResults.postId))
    .where(eq(searchResults.searchId, searchId))
    .groupBy(analyses.model);
}
