// Display labels and formatting shared by server and client components.
import type { DraftStatus } from "@/lib/draft-rules";

/**
 * Review statuses, named after what happens next, used the same way on the
 * tabs, the status pill and the empty states.
 */
export const draftStatusLabels: Record<DraftStatus, { label: string; empty: string }> = {
  pending: { label: "To review", empty: "No messages waiting for review." },
  approved: { label: "Ready to send", empty: "No approved messages waiting to be sent." },
  sent: { label: "Sent", empty: "No messages sent yet." },
  rejected: { label: "Not contacting", empty: "No one set aside." },
};

export const lifeEventLabels = {
  new_baby: "New baby",
  buying_home: "Buying a home",
  losing_parent: "Losing a parent",
  starting_business: "Starting a business",
  other: "Other life event",
  none: "Not a life event",
} as const;

export const platformLabels = {
  bluesky: "Bluesky",
  hackernews: "Hacker News",
  mastodon: "Mastodon",
  reddit: "Reddit",
} as const;

export const sensitivityLabels = {
  low: "Low sensitivity",
  medium: "Medium sensitivity",
  high: "High sensitivity",
} as const;

/**
 * Suggested search phrases per life event. Multi-word keywords are searched as
 * exact phrases, so short, common phrasings find the most posts. Grief posts
 * get no message automatically; a reviewer can ask for a condolence message.
 */
export const keywordSuggestions = [
  {
    label: "New baby",
    keywords: ["gave birth", "baby girl born", "#newbaby"],
  },
  {
    label: "Buying a home",
    keywords: ["bought our first house", "got the keys", "#firsthome"],
  },
  {
    label: "Starting a business",
    keywords: ["started my own business", "opened my own", "#smallbusinessowner"],
  },
  {
    label: "Losing a parent",
    keywords: ["my dad passed away", "lost my mom"],
  },
] as const;

// A fixed time zone keeps server and browser output identical (no hydration mismatch).
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(date: Date | null): string {
  return date ? dateFormat.format(date) : "Unknown date";
}

/** Small amounts keep a third decimal, so a few cents don't show as $0.00. */
export function formatUsd(amount: number): string {
  return "$" + amount.toFixed(amount < 0.1 ? 3 : 2);
}
