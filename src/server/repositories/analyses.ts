import type { PostAnalysis } from "../ai/analyze";
import { getDb } from "../db";
import { analyses, drafts } from "../db/schema";

/**
 * Saves a post's analysis and, if there is one, its draft reply, together.
 * If the post was already analyzed (e.g. two batches raced), nothing changes.
 */
export async function saveAnalysis(
  postId: string,
  analysis: PostAnalysis,
): Promise<void> {
  await getDb().transaction(async (tx) => {
    const inserted = await tx
      .insert(analyses)
      .values({
        postId,
        lifeEvent: analysis.lifeEvent,
        relevance: analysis.relevance,
        sensitivity: analysis.sensitivity,
        shouldContact: analysis.shouldContact,
        reasoning: analysis.reasoning,
        model: analysis.model,
        ...analysis.usage,
      })
      .onConflictDoNothing({ target: analyses.postId })
      .returning({ id: analyses.id });

    // Only create a draft if this call actually saved the analysis.
    if (inserted.length > 0 && analysis.draftReply) {
      await tx.insert(drafts).values({ postId, body: analysis.draftReply });
    }
  });
}
