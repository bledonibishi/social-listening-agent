import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const platformEnum = pgEnum("platform", [
  "bluesky",
  "hackernews",
  "mastodon",
  "reddit",
]);

export const searchStatusEnum = pgEnum("search_status", [
  "pending",
  "running",
  "completed",
  "failed",
]);

// The life events the business cares about, plus "other" (a life event we
// don't target) and "none" (the post isn't about a life event at all).
export const lifeEventEnum = pgEnum("life_event", [
  "new_baby",
  "buying_home",
  "losing_parent",
  "starting_business",
  "other",
  "none",
]);

export const sensitivityEnum = pgEnum("sensitivity", ["low", "medium", "high"]);

// pending  -> waiting for a person to review
// approved -> a person approved it (possibly after editing), not sent yet
// rejected -> a person decided not to use it
// sent     -> a person sent it themselves on the platform and marked it as sent
export const draftStatusEnum = pgEnum("draft_status", [
  "pending",
  "approved",
  "rejected",
  "sent",
]);
// How the reviewer sent an approved message: a public reply under the post, or
// a private message (DM) to the author.
export const sendChannelEnum = pgEnum("send_channel", ["reply", "dm"]);

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** One run of "find people talking about these keywords". */
export const searches = pgTable("searches", {
  id: uuid("id").primaryKey().defaultRandom(),
  keywords: text("keywords").array().notNull(),
  platforms: platformEnum("platforms").array().notNull(),
  status: searchStatusEnum("status").notNull().default("pending"),
  error: text("error"),
  createdAt: createdAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

/** A person on a platform. The same handle is stored once per platform. */
export const authors = pgTable(
  "authors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platform: platformEnum("platform").notNull(),
    handle: text("handle").notNull(),
    displayName: text("display_name"),
    profileUrl: text("profile_url"),
    createdAt: createdAt(),
  },
  (t) => [unique("authors_platform_handle_unique").on(t.platform, t.handle)],
);

/**
 * A public post we collected. (platform, external_id) is unique, so a post
 * found by several searches is stored, and analyzed, only once.
 */
export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platform: platformEnum("platform").notNull(),
    externalId: text("external_id").notNull(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    text: text("text").notNull(),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    // The original API response, kept for debugging and future re-processing.
    raw: jsonb("raw"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    // Failed analysis attempts. After a few, the post is skipped instead of
    // being retried forever; the last error is kept so the reason is visible.
    analysisAttempts: integer("analysis_attempts").notNull().default(0),
    lastAnalysisError: text("last_analysis_error"),
  },
  (t) => [
    unique("posts_platform_external_id_unique").on(t.platform, t.externalId),
    index("posts_author_id_idx").on(t.authorId),
  ],
);

/** Which posts each search found (many-to-many). */
export const searchResults = pgTable(
  "search_results",
  {
    searchId: uuid("search_id")
      .notNull()
      .references(() => searches.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    matchedKeyword: text("matched_keyword"),
  },
  (t) => [
    primaryKey({ columns: [t.searchId, t.postId] }),
    index("search_results_post_id_idx").on(t.postId),
  ],
);

/** The AI's reading of a post. One per post, separate from drafts so a reply can
 * be regenerated without re-classifying the post. */
export const analyses = pgTable(
  "analyses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id")
      .notNull()
      .unique()
      .references(() => posts.id, { onDelete: "cascade" }),
    lifeEvent: lifeEventEnum("life_event").notNull(),
    relevance: integer("relevance").notNull(),
    sensitivity: sensitivityEnum("sensitivity").notNull(),
    shouldContact: boolean("should_contact").notNull(),
    reasoning: text("reasoning").notNull(),
    model: text("model").notNull(),
    // Token usage of the AI call, to know what analysis costs. Null for rows
    // saved before this was tracked.
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cacheWriteTokens: integer("cache_write_tokens"),
    cacheReadTokens: integer("cache_read_tokens"),
    createdAt: createdAt(),
  },
  (t) => [check("analyses_relevance_range", sql`${t.relevance} between 0 and 100`)],
);

/**
 * A suggested message for a post. Nothing is ever sent by the app: a person
 * reviews it, sends it themselves, and marks it as sent.
 */
export const drafts = pgTable(
  "drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    // What the AI wrote. Never overwritten, so we can compare it to edits.
    body: text("body").notNull(),
    // What the reviewer changed it to, if anything.
    editedBody: text("edited_body"),
    status: draftStatusEnum("status").notNull().default("pending"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentVia: sendChannelEnum("sent_via"),
    createdAt: createdAt(),
  },
  (t) => [
    // One message per post: a double click or two reviewers can't create two.
    unique("drafts_post_id_unique").on(t.postId),
    index("drafts_status_idx").on(t.status),
  ],
);
