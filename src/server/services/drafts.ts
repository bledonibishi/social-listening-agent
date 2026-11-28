import { allowedFrom, prepareEditedBody, type SendChannel } from "@/lib/draft-rules";

import * as Sentry from "@sentry/nextjs";

import { draftCondolence } from "../ai/condolence";
import {
  getDraft,
  getPostForCondolence,
  insertDraftIfNone,
  updateDraftStatus,
} from "../repositories/review";

export type DraftResult = { ok: true } | { ok: false; error: string };

// The update only applies if the draft is still in an allowed status, so this
// covers both "not allowed from this status" and "someone else changed it first".
const STALE =
  "This draft can't be changed from its current status. Refresh to see the latest.";

export async function approveDraft(
  id: string,
  submittedText: string,
): Promise<DraftResult> {
  const draft = await getDraft(id);
  if (!draft) return { ok: false, error: "Draft not found." };

  const prepared = prepareEditedBody(draft.body, submittedText);
  if ("error" in prepared) return { ok: false, error: prepared.error };

  const updated = await updateDraftStatus(id, allowedFrom.approve, {
    status: "approved",
    editedBody: prepared.editedBody,
    reviewedAt: new Date(),
  });
  return updated ? { ok: true } : { ok: false, error: STALE };
}

export async function rejectDraft(id: string): Promise<DraftResult> {
  const updated = await updateDraftStatus(id, allowedFrom.reject, {
    status: "rejected",
    reviewedAt: new Date(),
  });
  return updated ? { ok: true } : { ok: false, error: STALE };
}

export async function markDraftSent(id: string, via: SendChannel): Promise<DraftResult> {
  const updated = await updateDraftStatus(id, allowedFrom.markSent, {
    status: "sent",
    sentAt: new Date(),
    sentVia: via,
  });
  return updated ? { ok: true } : { ok: false, error: STALE };
}

export async function reopenDraft(id: string): Promise<DraftResult> {
  const updated = await updateDraftStatus(id, allowedFrom.reopen, {
    status: "pending",
    reviewedAt: null,
  });
  return updated ? { ok: true } : { ok: false, error: STALE };
}

/**
 * Grief posts never get a message automatically. This runs only when a
 * reviewer asks for one, and the result goes through the normal review.
 */
export async function requestCondolence(postId: string): Promise<DraftResult> {
  const row = await getPostForCondolence(postId);
  if (!row) return { ok: false, error: "Post not found." };
  if (row.lifeEvent !== "losing_parent") {
    return {
      ok: false,
      error: "Condolence messages are only for posts about losing a parent.",
    };
  }
  if (row.draftId) return { ok: false, error: "This post already has a message." };

  let body: string;
  try {
    body = await draftCondolence({ ...row.post, author: row.author });
  } catch (error) {
    Sentry.captureException(error, { tags: { stage: "condolence" }, extra: { postId } });
    return { ok: false, error: "Couldn't write a message right now. Try again." };
  }

  const added = await insertDraftIfNone(postId, body);
  return added ? { ok: true } : { ok: false, error: "This post already has a message." };
}
