import { describe, expect, it } from "vitest";

import { estimateCostUsd, toTokenUsage } from "../../src/server/ai/cost";

describe("estimateCostUsd", () => {
  it("prices each kind of token separately", () => {
    // 1M of each: 4 + 20 + 5 + 0.2
    const million = {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      cacheWriteTokens: 1_000_000,
      cacheReadTokens: 1_000_000,
    };
    expect(estimateCostUsd(million, "claude-opus-5-5")).toBeCloseTo(29.2);
  });

  it("returns null for a model without a known price", () => {
    const usage = {
      inputTokens: 1,
      outputTokens: 1,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
    };
    expect(estimateCostUsd(usage, "some-fallback-model")).toBeNull();
  });
});

describe("toTokenUsage", () => {
  it("treats missing cache fields as zero", () => {
    expect(toTokenUsage({ input_tokens: 10, output_tokens: 5 })).toEqual({
      inputTokens: 10,
      outputTokens: 5,
      cacheWriteTokens: 0,
      cacheReadTokens: 0,
    });
  });
});
