import { analyzePost } from "../ai/analyze";
import { mapSettled } from "../lib/concurrency";
import { saveAnalysis } from "../repositories/analyses";
import {
  countAnalysisProgress,
  findUnanalyzedPosts,
  type StoredPost,
} from "../repositories/posts";
import type { NormalizedPost } from "../sources/types";

// Each call takes ~2-4s. 10 posts, 5 at a time, keeps one batch well under the
// serverless time limit, and gives the UI regular progress updates.
export const BATCH_SIZE = 10;
const CONCURRENCY = 5;

export interface BatchResult {
  analyzed: number;
  failed: number;
  /** Posts in this search still waiting for analysis. */
  remaining: number;
  total: number;
}

/**
 * Step 2 of the pipeline: analyze the next batch of a search's posts with
 * Claude and save the results. Call it repeatedly until `remaining` is 0, or
 * until a batch analyzes nothing (only failures left), so a post that keeps
 * failing can't cause an endless loop.
 *
 * A post that fails (API error, refusal) is left unanalyzed and counted in
 * `failed`, so it can be retried; the rest of the batch still completes.
 */
export async function analyzeNextBatch(searchId: string): Promise<BatchResult> {
  const batch = await findUnanalyzedPosts(searchId, BATCH_SIZE);

  const results = await mapSettled(batch, CONCURRENCY, async (post) => {
    const analysis = await analyzePost(toNormalizedPost(post));
    await saveAnalysis(post.id, analysis);
  });

  let failed = 0;
  results.forEach((result, i) => {
    if (result.status === "rejected") {
      failed++;
      console.error(`Analysis failed for post ${batch[i].id}`, result.reason);
    }
  });

  const { total, analyzed } = await countAnalysisProgress(searchId);
  return {
    analyzed: batch.length - failed,
    failed,
    remaining: total - analyzed,
    total,
  };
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
