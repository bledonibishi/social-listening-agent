import { describe, expect, it } from "vitest";

import type { FoundPost } from "../../src/server/repositories/posts";
import {
  dedupePosts,
  isWorthAnalyzing,
  MAX_KEYWORDS,
  normalizeKeywords,
} from "../../src/server/services/search";

function found(
  externalId: string,
  text = "We just closed on our first house!",
): FoundPost {
  return {
    matchedKeyword: "first house",
    post: {
      platform: "bluesky",
      externalId,
      url: `https://bsky.app/post/${externalId}`,
      text,
      postedAt: null,
      author: { handle: "jane.bsky.social", displayName: null, profileUrl: null },
      raw: {},
    },
  };
}

describe("normalizeKeywords", () => {
  it("trims, collapses spaces and drops empty and duplicate keywords", () => {
    expect(normalizeKeywords(["  new   baby ", "", "New Baby", "#firsthome"])).toEqual([
      "new baby",
      "#firsthome",
    ]);
  });

  it(`keeps at most ${MAX_KEYWORDS} keywords`, () => {
    const many = ["a", "b", "c", "d", "e", "f", "g"];
    expect(normalizeKeywords(many)).toHaveLength(MAX_KEYWORDS);
  });
});

describe("dedupePosts", () => {
  it("keeps the first occurrence of each post", () => {
    const first = found("1");
    const result = dedupePosts([
      first,
      found("2"),
      { ...found("1"), matchedKeyword: "other" },
    ]);
    expect(result.map((f) => f.post.externalId)).toEqual(["1", "2"]);
    expect(result[0]).toBe(first);
  });
});

describe("isWorthAnalyzing", () => {
  it("skips posts too short to describe a life event", () => {
    expect(isWorthAnalyzing(found("1", "congrats!!"))).toBe(false);
    expect(isWorthAnalyzing(found("1", "   "))).toBe(false);
    expect(isWorthAnalyzing(found("1"))).toBe(true);
  });
});
