import * as Sentry from "@sentry/nextjs";

import { analyzePost } from "../ai/analyze";
import { mapSettled } from "../lib/concurrency";
import { saveAnalysis } from "../repositories/analyses";
import {
  countAnalysisProgress,
  findUnanalyzedPosts,
  recordAnalysisFailure,
  type StoredPost,
} from "../repositories/posts";
import type { NormalizedPost } from "../sources/types";

// Each call takes ~2-4s. 10 posts, 5 at a time, keeps one batch well under the
// serverless time limit, and gives the UI regular progress updates.
export const BATCH_SIZE = 10;
const CONCURRENCY = 5;
// After this many failed attempts a post is skipped, so one bad post can't be
// retried (and paid for) forever.
export const MAX_ANALYSIS_ATTEMPTS = 3;

export interface BatchResult {
  analyzed: number;
  failed: number;
  /** Posts in this search still waiting for analysis (and still retryable). */
  remaining: number;
  /** Posts skipped after MAX_ANALYSIS_ATTEMPTS failures. */
  gaveUp: number;
  total: number;
}

/**
 * Step 2 of the pipeline: analyze the next batch of a search's posts with
 * Claude and save the results. Call it repeatedly until `remaining` is 0.
 *
 * A post that fails (API error, refusal, bad output) is left unanalyzed, its
 * attempt count goes up and the error is saved; the rest of the batch still
 * completes. Later batches retry it until MAX_ANALYSIS_ATTEMPTS, then it is
 * skipped. Every batch either analyzes a post or uses up an attempt, so the
 * loop always ends.
 */
export async function analyzeNextBatch(searchId: string): Promise<BatchResult> {
  const batch = await findUnanalyzedPosts(searchId, BATCH_SIZE, MAX_ANALYSIS_ATTEMPTS);

  const results = await mapSettled(batch, CONCURRENCY, async (post) => {
    const analysis = await analyzePost(toNormalizedPost(post));
    await saveAnalysis(post.id, analysis);
  });

  const failures = results.flatMap((result, i) =>
    result.status === "rejected" ? [{ post: batch[i], reason: result.reason }] : [],
  );
  await Promise.all(
    failures.map(({ post, reason }) => {
      console.error(`Analysis failed for post ${post.id}`, reason);
      // IDs only: the post text stays in our database.
      Sentry.captureException(reason, {
        tags: { stage: "analysis", platform: post.platform },
        extra: { postId: post.id, searchId, attempt: post.analysisAttempts + 1 },
      });
      return recordAnalysisFailure(post.id, errorMessage(reason));
    }),
  );

  const { total, analyzed, gaveUp } = await countAnalysisProgress(
    searchId,
    MAX_ANALYSIS_ATTEMPTS,
  );
  return {
    analyzed: batch.length - failures.length,
    failed: failures.length,
    remaining: total - analyzed - gaveUp,
    gaveUp,
    total,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function toNormalizedPost(post: StoredPost): NormalizedPost {
  return {
    platform: post.platform,
    externalId: post.externalId,
    url: post.url,
    text: post.text,
    postedAt: post.postedAt,
    author: post.author,
    raw: post.raw,
  };
}
