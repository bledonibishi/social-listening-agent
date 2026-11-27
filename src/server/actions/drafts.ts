"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { SEND_CHANNELS } from "@/lib/draft-rules";

import { requireAccess } from "../access/require-access";
import {
  approveDraft,
  markDraftSent,
  rejectDraft,
  reopenDraft,
  type DraftResult,
} from "../services/drafts";

// Server actions can be called with any input, so validate the id first.
const draftId = z.uuid();
const sendChannel = z.enum(SEND_CHANNELS);

async function run(action: () => Promise<DraftResult>): Promise<DraftResult> {
  await requireAccess();
  const result = await action();
  // Re-render the current page with fresh data.
  if (result.ok) refresh();
  return result;
}

export async function approveDraftAction(id: string, text: string): Promise<DraftResult> {
  return run(() => approveDraft(draftId.parse(id), String(text)));
}

export async function rejectDraftAction(id: string): Promise<DraftResult> {
  return run(() => rejectDraft(draftId.parse(id)));
}

export async function markDraftSentAction(id: string, via: string): Promise<DraftResult> {
  return run(() => markDraftSent(draftId.parse(id), sendChannel.parse(via)));
}

export async function reopenDraftAction(id: string): Promise<DraftResult> {
  return run(() => reopenDraft(draftId.parse(id)));
}
