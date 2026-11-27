// Draft review rules shared by the server (enforcement) and the browser (which
// buttons to show, character counter). No server imports allowed here.
import type { draftStatusEnum, sendChannelEnum } from "@/server/db/schema";

export type DraftStatus = (typeof draftStatusEnum.enumValues)[number];
export type SendChannel = (typeof sendChannelEnum.enumValues)[number];

export const SEND_CHANNELS = ["reply", "dm"] as const satisfies readonly SendChannel[];

// Bluesky's limit for a post or reply.
export const MAX_MESSAGE_LENGTH = 300;

/**
 * The review workflow. Nothing in the app sends anything: "sent" only records
 * that a person sent the message themselves on the platform.
 *
 *   pending  --approve-->  approved  --markSent-->  sent
 *   pending  --reject--->  rejected
 *   approved/rejected --reopen--> pending
 */
export const allowedFrom = {
  approve: ["pending"],
  reject: ["pending"],
  markSent: ["approved"],
  reopen: ["approved", "rejected"],
} satisfies Record<string, DraftStatus[]>;

export type DraftAction = keyof typeof allowedFrom;

export function canApply(action: DraftAction, status: DraftStatus): boolean {
  return (allowedFrom[action] as DraftStatus[]).includes(status);
}

/** Checks the reviewer's text and returns what to store as edited_body. */
export function prepareEditedBody(
  originalBody: string,
  submitted: string,
): { editedBody: string | null } | { error: string } {
  const text = submitted.trim();
  if (!text) return { error: "The message can't be empty." };
  if (text.length > MAX_MESSAGE_LENGTH) {
    return {
      error: `Keep it under ${MAX_MESSAGE_LENGTH} characters (now ${text.length}).`,
    };
  }
  // Only store an edit if the reviewer actually changed something.
  return { editedBody: text === originalBody.trim() ? null : text };
}
