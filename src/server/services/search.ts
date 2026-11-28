import * as Sentry from "@sentry/nextjs";

import { mapSettled } from "../lib/concurrency";
import { saveFoundPosts, type FoundPost } from "../repositories/posts";
import {
  completeSearch,
  countSearchesSince,
  createSearch,
} from "../repositories/searches";
import { getSource, type Platform } from "../sources";

export const MAX_KEYWORDS = 5;
export const POSTS_PER_KEYWORD = 25;
// Each search can mean up to 125 AI calls. A cap across the whole app keeps a
// leaked password or a stuck script from running up the bill.
export const MAX_SEARCHES_PER_HOUR = 20;
// Shorter posts rarely say enough to tell a real life event; skipping them
// saves AI calls.
const MIN_TEXT_LENGTH = 20;
// Congratulating someone months after the fact feels odd, so older posts are
// skipped without asking the AI.
export const MAX_POST_AGE_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SearchSummary {
  searchId: string;
  /** Unique posts saved for this search. */
  postCount: number;
  /** Keyword/platform pairs whose search failed (others still ran). */
  failedQueries: string[];
}

/**
 * Step 1 of the pipeline: search every platform for every keyword, clean up the
 * results and save them. Analysis happens separately (see analysis.ts), in
 * small batches, so no single request runs for too long.
 */
export async function runSearch(input: {
  keywords: string[];
  platforms: Platform[];
}): Promise<SearchSummary> {
  const keywords = normalizeKeywords(input.keywords);
  if (keywords.length === 0) throw new Error("Enter at least one keyword");

  const search = await createSearch({ keywords, platforms: input.platforms });

  try {
    const queries = input.platforms.flatMap((platform) =>
      keywords.map((keyword) => ({ platform, keyword })),
    );
    // Ask for recent posts only, so the per-keyword limit isn't spent on posts
    // isWorthAnalyzing would drop anyway.
    const since = new Date(Date.now() - MAX_POST_AGE_DAYS * DAY_MS);
    // Query the platforms in parallel; one failing query doesn't stop the rest.
    const results = await mapSettled(queries, 4, ({ platform, keyword }) =>
      getSource(platform).search(keyword, { limit: POSTS_PER_KEYWORD, since }),
    );

    const found: FoundPost[] = [];
    const failedQueries: string[] = [];
    results.forEach((result, i) => {
      const { platform, keyword } = queries[i];
      if (result.status === "fulfilled") {
        found.push(...result.value.map((post) => ({ post, matchedKeyword: keyword })));
      } else {
        failedQueries.push(`${platform}: ${keyword}`);
        console.error(`Search failed for ${platform} "${keyword}"`, result.reason);
        // The keyword is what the user typed, not personal data, so it is
        // useful context for a failing query.
        Sentry.captureException(result.reason, {
          tags: { stage: "search", platform },
          extra: { searchId: search.id, keyword },
        });
      }
    });

    if (failedQueries.length === queries.length) {
      throw new Error("Every search query failed");
    }

    const unique = dedupePosts(found).filter((f) => isWorthAnalyzing(f));
    await saveFoundPosts(search.id, unique);
    await completeSearch(search.id, {
      warning:
        failedQueries.length > 0
          ? `Some keywords couldn't be searched: ${failedQueries.join(", ")}`
          : undefined,
    });

    return { searchId: search.id, postCount: unique.length, failedQueries };
  } catch (error) {
    await completeSearch(search.id, {
      failed: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/** Trims, drops empties and duplicates (case-insensitive), caps the count. */
export function normalizeKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of keywords) {
    const keyword = raw.trim().replace(/\s+/g, " ");
    const key = keyword.toLowerCase();
    if (keyword && !seen.has(key)) {
      seen.add(key);
      result.push(keyword);
    }
  }
  return result.slice(0, MAX_KEYWORDS);
}

/** Keeps the first occurrence of each post (several keywords can find the same one). */
export function dedupePosts(found: FoundPost[]): FoundPost[] {
  const seen = new Set<string>();
  return found.filter(({ post }) => {
    const key = `${post.platform}:${post.externalId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * A cheap check before spending an AI call on a post: long enough to say
 * something, and recent. Posts without a date are kept; the AI sees "unknown".
 */
export function isWorthAnalyzing({ post }: FoundPost, now = new Date()): boolean {
  if (post.text.trim().length < MIN_TEXT_LENGTH) return false;
  if (
    post.postedAt &&
    now.getTime() - post.postedAt.getTime() > MAX_POST_AGE_DAYS * DAY_MS
  ) {
    return false;
  }
  return true;
}

/** Null if another search may start now, otherwise a message for the user. */
export async function checkSearchQuota(now = new Date()): Promise<string | null> {
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const recent = await countSearchesSince(hourAgo);
  return recent >= MAX_SEARCHES_PER_HOUR
    ? `The limit of ${MAX_SEARCHES_PER_HOUR} searches per hour is reached. Open an earlier search or try again later.`
    : null;
}
