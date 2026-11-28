import { describe, expect, it } from "vitest";

import { toNormalizedPost, toSearchQuery } from "../../src/server/sources/bluesky";

// Trimmed copy of a real post object from app.bsky.feed.searchPosts.
const postView = {
  uri: "at://did:plc:abc123/app.bsky.feed.post/3n2jbggwdik2t",
  cid: "bafyreib",
  author: {
    did: "did:plc:abc123",
    handle: "jane.bsky.social",
    displayName: "Jane Doe",
  },
  record: {
    $type: "app.bsky.feed.post",
    text: "We just closed on our first house! 🏠",
    createdAt: "2026-11-17T14:38:24.961Z",
  },
  indexedAt: "2026-11-17T14:38:25.000Z",
};

describe("toNormalizedPost", () => {
  it("maps a Bluesky post to the common shape", () => {
    expect(toNormalizedPost(postView)).toEqual({
      platform: "bluesky",
      externalId: "at://did:plc:abc123/app.bsky.feed.post/3n2jbggwdik2t",
      url: "https://bsky.app/profile/jane.bsky.social/post/3n2jbggwdik2t",
      text: "We just closed on our first house! 🏠",
      postedAt: new Date("2026-11-17T14:38:24.961Z"),
      author: {
        handle: "jane.bsky.social",
        displayName: "Jane Doe",
        profileUrl: "https://bsky.app/profile/jane.bsky.social",
      },
      raw: postView,
    });
  });

  it("uses null when the display name is missing or empty", () => {
    const post = { ...postView, author: { handle: "jane.bsky.social", displayName: "" } };
    expect(toNormalizedPost(post)?.author.displayName).toBeNull();
  });

  it("uses null for a missing or invalid date", () => {
    const noDate = { ...postView, record: { text: "hi" } };
    const badDate = { ...postView, record: { text: "hi", createdAt: "not a date" } };
    expect(toNormalizedPost(noDate)?.postedAt).toBeNull();
    expect(toNormalizedPost(badDate)?.postedAt).toBeNull();
  });

  it("returns null for malformed posts instead of throwing", () => {
    expect(toNormalizedPost({})).toBeNull();
    expect(toNormalizedPost({ ...postView, record: {} })).toBeNull();
    expect(toNormalizedPost(null)).toBeNull();
  });
});

describe("toSearchQuery", () => {
  it("quotes multi-word keywords so Bluesky matches the exact phrase", () => {
    expect(toSearchQuery("first home")).toBe('"first home"');
    expect(toSearchQuery("  got the keys ")).toBe('"got the keys"');
  });

  it("leaves single words, hashtags and already-quoted keywords alone", () => {
    expect(toSearchQuery("homeowner")).toBe("homeowner");
    expect(toSearchQuery("#newbaby")).toBe("#newbaby");
    expect(toSearchQuery('"first home" keys')).toBe('"first home" keys');
  });
});
