import { z } from "zod";

import type { NormalizedPost, SearchOptions, SourceAdapter } from "./types";

// A stuck request should fail the query (the others still run), not hang the search.
const REQUEST_TIMEOUT_MS = 10_000;

// Bluesky's official API (AT Protocol). We call it through the bsky.social
// server, which requires a logged-in session for search.
// Docs: https://docs.bsky.app/docs/api/app-bsky-feed-search-posts
const SERVICE_URL = "https://bsky.social/xrpc";

// The API allows at most 100 results per request.
const MAX_LIMIT = 100;

// --- Response shapes (only the fields we use) -------------------------------

const sessionSchema = z.object({
  accessJwt: z.string(),
});

const postViewSchema = z.object({
  uri: z.string(), // at://did:plc:xyz/app.bsky.feed.post/<rkey>
  author: z.object({
    handle: z.string(),
    displayName: z.string().optional(),
  }),
  record: z.object({
    text: z.string(),
    createdAt: z.string().optional(),
  }),
});

const searchResponseSchema = z.object({
  posts: z.array(z.unknown()),
});

export type BlueskyPostView = z.infer<typeof postViewSchema>;

// --- Mapping ------------------------------------------------------------------

/** Maps one Bluesky post to our shape. Returns null if the post is malformed. */
export function toNormalizedPost(raw: unknown): NormalizedPost | null {
  const parsed = postViewSchema.safeParse(raw);
  if (!parsed.success) return null;

  const post = parsed.data;
  // The last part of the at:// URI is the post's key, used in its web URL.
  const rkey = post.uri.split("/").pop();
  if (!rkey) return null;

  const { handle, displayName } = post.author;
  const profileUrl = `https://bsky.app/profile/${handle}`;
  const postedAt = post.record.createdAt ? new Date(post.record.createdAt) : null;

  return {
    platform: "bluesky",
    externalId: post.uri,
    url: `${profileUrl}/post/${rkey}`,
    text: post.record.text,
    postedAt: postedAt && !Number.isNaN(postedAt.getTime()) ? postedAt : null,
    author: { handle, displayName: displayName || null, profileUrl },
    raw,
  };
}

// --- Session --------------------------------------------------------------------

// Logging in is rate-limited, so we reuse the session token for a while
// instead of creating a new session for every search.
const SESSION_TTL_MS = 60 * 60 * 1000;
let cachedSession: { token: string; expiresAt: number } | undefined;

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedSession && cachedSession.expiresAt > Date.now()) {
    return cachedSession.token;
  }

  const identifier = process.env.BLUESKY_HANDLE;
  const password = process.env.BLUESKY_APP_PASSWORD;
  if (!identifier || !password) {
    throw new Error("Set BLUESKY_HANDLE and BLUESKY_APP_PASSWORD to search Bluesky");
  }

  const res = await fetch(`${SERVICE_URL}/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Bluesky login failed (${res.status})`);
  }

  const { accessJwt } = sessionSchema.parse(await res.json());
  cachedSession = { token: accessJwt, expiresAt: Date.now() + SESSION_TTL_MS };
  return accessJwt;
}

// --- Search ---------------------------------------------------------------------

/**
 * Bluesky matches the words of a query anywhere in a post, so "first home"
 * also finds "first time ... home game". Quoting multi-word keywords makes it
 * an exact phrase. Hashtags and keywords the user already quoted are left alone.
 */
export function toSearchQuery(keyword: string): string {
  const trimmed = keyword.trim();
  if (!/\s/.test(trimmed) || trimmed.includes('"')) return trimmed;
  return `"${trimmed}"`;
}

async function fetchSearch(keyword: string, options: SearchOptions, token: string) {
  const params = new URLSearchParams({
    q: toSearchQuery(keyword),
    limit: String(Math.min(options.limit, MAX_LIMIT)),
    sort: "latest",
  });
  if (options.since) params.set("since", options.since.toISOString());
  return fetch(`${SERVICE_URL}/app.bsky.feed.searchPosts?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function search(keyword: string, options: SearchOptions) {
  let res = await fetchSearch(keyword, options, await getAccessToken());

  // The token may have expired early: log in again once and retry.
  if (res.status === 401) {
    res = await fetchSearch(keyword, options, await getAccessToken(true));
  }
  if (!res.ok) {
    throw new Error(`Bluesky search failed (${res.status})`);
  }

  const { posts } = searchResponseSchema.parse(await res.json());
  return posts.map(toNormalizedPost).filter((p): p is NormalizedPost => p !== null);
}

export const blueskySource: SourceAdapter = {
  platform: "bluesky",
  search,
};
