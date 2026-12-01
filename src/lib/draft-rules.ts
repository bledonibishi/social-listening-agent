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

/**
 * Messages someone still has to act on: review them, or send the approved
 * ones. "To contact" means these, everywhere; sent and set-aside messages are
 * done.
 */
export const OPEN_STATUSES = [
  "pending",
  "approved",
] as const satisfies readonly DraftStatus[];

export function isOpen(status: DraftStatus): boolean {
  return (OPEN_STATUSES as readonly DraftStatus[]).includes(status);
}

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

/**
 * The text that was approved: the reviewer's edit if there is one, otherwise
 * the AI's draft. Once a draft is past review, the screen, Copy and the
 * confirmation use this saved text, never unsaved local edits.
 */
export function messageToSend(draft: {
  body: string;
  editedBody: string | null;
}): string {
  return (draft.editedBody ?? draft.body).trim();
}

// Checks that don't rely on the model: a draft should be a personal note, so a
// link or a sales word is worth a second look before sending (and is a sign a
// post tried to steer the AI).
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|app|ly|me|link)\b/i;
const SALES_WORDS =
  // Not "offer" on its own: "our offer got accepted" is how people describe
  // buying a house (the eval caught this false alarm).
  /\b(?:insurance|insure|polic(?:y|ies)|quotes?|coverage|premiums?|discounts?|special offer|limited offer|sign up|dm me|message me|link in bio)\b/i;

export function draftWarnings(text: string): string[] {
  const warnings: string[] = [];
  if (LINK.test(text)) warnings.push("Contains a link");
  const sales = text.match(SALES_WORDS);
  if (sales) warnings.push(`Mentions “${sales[0]}”, which can read as a sales pitch`);
  return warnings;
}
