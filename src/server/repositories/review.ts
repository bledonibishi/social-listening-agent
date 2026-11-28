import { and, desc, eq, inArray, sql } from "drizzle-orm";

import type { DraftStatus } from "@/lib/draft-rules";

import { getDb } from "../db";
import { analyses, authors, drafts, posts, searchResults } from "../db/schema";

export type { DraftStatus };

/** Everything the UI needs to show one post: who wrote it, the AI's read, the draft. */
export interface ReviewItem {
  post: Pick<
    typeof posts.$inferSelect,
    | "id"
    | "platform"
    | "url"
    | "text"
    | "postedAt"
    | "analysisAttempts"
    | "lastAnalysisError"
  >;
  author: Pick<typeof authors.$inferSelect, "handle" | "displayName" | "profileUrl">;
  analysis: Pick<
    typeof analyses.$inferSelect,
    "lifeEvent" | "relevance" | "sensitivity" | "shouldContact" | "reasoning"
  > | null;
  draft: Pick<
    typeof drafts.$inferSelect,
    "id" | "body" | "editedBody" | "status" | "reviewedAt" | "sentAt" | "sentVia"
  > | null;
}

const reviewColumns = {
  post: {
    id: posts.id,
    platform: posts.platform,
    url: posts.url,
    text: posts.text,
    postedAt: posts.postedAt,
    analysisAttempts: posts.analysisAttempts,
    lastAnalysisError: posts.lastAnalysisError,
  },
  author: {
    handle: authors.handle,
    displayName: authors.displayName,
    profileUrl: authors.profileUrl,
  },
  analysis: {
    lifeEvent: analyses.lifeEvent,
    relevance: analyses.relevance,
    sensitivity: analyses.sensitivity,
    shouldContact: analyses.shouldContact,
    reasoning: analyses.reasoning,
  },
  draft: {
    id: drafts.id,
    body: drafts.body,
    editedBody: drafts.editedBody,
    status: drafts.status,
    reviewedAt: drafts.reviewedAt,
    sentAt: drafts.sentAt,
    sentVia: drafts.sentVia,
  },
};

/** All posts a search found, most relevant first (unanalyzed posts last). */
export async function getSearchResults(searchId: string): Promise<ReviewItem[]> {
  return getDb()
    .select(reviewColumns)
    .from(searchResults)
    .innerJoin(posts, eq(posts.id, searchResults.postId))
    .innerJoin(authors, eq(authors.id, posts.authorId))
    .leftJoin(analyses, eq(analyses.postId, posts.id))
    .leftJoin(drafts, eq(drafts.postId, posts.id))
    .where(eq(searchResults.searchId, searchId))
    .orderBy(sql`${analyses.relevance} desc nulls last`, desc(posts.postedAt));
}

/** Drafts in the given statuses, across all searches, most relevant first. */
export async function listDrafts(statuses: DraftStatus[]): Promise<ReviewItem[]> {
  return getDb()
    .select(reviewColumns)
    .from(drafts)
    .innerJoin(posts, eq(posts.id, drafts.postId))
    .innerJoin(authors, eq(authors.id, posts.authorId))
    .leftJoin(analyses, eq(analyses.postId, posts.id))
    .where(inArray(drafts.status, statuses))
    .orderBy(desc(analyses.relevance), desc(drafts.createdAt));
}

/** How many drafts are in each status, for the review tabs. */
export async function countDraftsByStatus(): Promise<Record<DraftStatus, number>> {
  const rows = await getDb()
    .select({ status: drafts.status, count: sql<number>`count(*)::int` })
    .from(drafts)
    .groupBy(drafts.status);
  const counts: Record<DraftStatus, number> = {
    pending: 0,
    approved: 0,
    rejected: 0,
    sent: 0,
  };
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

/**
 * Moves a draft to a new status, but only if it is currently in one of the
 * `from` statuses. Checking and updating in one statement means two reviewers
 * clicking at once can't both win. Returns false if the draft wasn't updated.
 */
export async function updateDraftStatus(
  id: string,
  from: DraftStatus[],
  set: Partial<
    Pick<
      typeof drafts.$inferInsert,
      "status" | "editedBody" | "reviewedAt" | "sentAt" | "sentVia"
    >
  >,
): Promise<boolean> {
  const updated = await getDb()
    .update(drafts)
    .set(set)
    .where(and(eq(drafts.id, id), inArray(drafts.status, from)))
    .returning({ id: drafts.id });
  return updated.length > 0;
}

export async function getDraft(id: string) {
  const [draft] = await getDb().select().from(drafts).where(eq(drafts.id, id));
  return draft;
}

/** A post with what the condolence flow needs to check before drafting. */
export async function getPostForCondolence(postId: string) {
  const [row] = await getDb()
    .select({
      post: posts,
      author: {
        handle: authors.handle,
        displayName: authors.displayName,
        profileUrl: authors.profileUrl,
      },
      lifeEvent: analyses.lifeEvent,
      draftId: drafts.id,
    })
    .from(posts)
    .innerJoin(authors, eq(authors.id, posts.authorId))
    .leftJoin(analyses, eq(analyses.postId, posts.id))
    .leftJoin(drafts, eq(drafts.postId, posts.id))
    .where(eq(posts.id, postId));
  return row;
}

/** Adds a draft unless the post already has one. Returns whether it was added. */
export async function insertDraftIfNone(postId: string, body: string): Promise<boolean> {
  const inserted = await getDb()
    .insert(drafts)
    .values({ postId, body })
    .onConflictDoNothing({ target: drafts.postId })
    .returning({ id: drafts.id });
  return inserted.length > 0;
}
