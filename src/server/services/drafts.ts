import { allowedFrom, prepareEditedBody, type SendChannel } from "@/lib/draft-rules";

import { getDraft, updateDraftStatus } from "../repositories/review";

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
