import { describe, expect, it } from "vitest";

import type { FoundPost } from "../../src/server/repositories/posts";
import {
  dedupePosts,
  isWorthAnalyzing,
  MAX_KEYWORDS,
  MAX_POST_AGE_DAYS,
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

  it(`skips posts older than ${MAX_POST_AGE_DAYS} days but keeps undated ones`, () => {
    const now = new Date("2026-11-26T12:00:00Z");
    const postedDaysAgo = (days: number): FoundPost => {
      const f = found("1");
      return {
        ...f,
        post: { ...f.post, postedAt: new Date(now.getTime() - days * 86_400_000) },
      };
    };
    expect(isWorthAnalyzing(postedDaysAgo(3), now)).toBe(true);
    expect(isWorthAnalyzing(postedDaysAgo(MAX_POST_AGE_DAYS), now)).toBe(true);
    expect(isWorthAnalyzing(postedDaysAgo(MAX_POST_AGE_DAYS + 1), now)).toBe(false);
    expect(isWorthAnalyzing(found("1"), now)).toBe(true);
  });
});
