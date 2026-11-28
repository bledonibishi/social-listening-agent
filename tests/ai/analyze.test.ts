import { describe, expect, it } from "vitest";

import { AnalysisRefusedError, toPostAnalysis } from "../../src/server/ai/analyze";
import type { PostAnalysisOutput } from "../../src/server/ai/schema";

const output: PostAnalysisOutput = {
  life_event: "buying_home",
  relevance: 92,
  sensitivity: "low",
  should_contact: true,
  reasoning: "First-person announcement of a first home.",
  draft_reply: "  Congrats on the keys! What room are you doing first?  ",
};

function response(
  overrides: Partial<{
    stop_reason: "end_turn" | "refusal" | "max_tokens";
    parsed_output: PostAnalysisOutput | null;
  }> = {},
) {
  return {
    stop_reason: "end_turn" as const,
    parsed_output: output,
    model: "claude-opus-5-5",
    usage: {
      input_tokens: 120,
      output_tokens: 80,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 700,
    },
    ...overrides,
  };
}

describe("toPostAnalysis", () => {
  it("maps the model output to our shape and trims the draft", () => {
    expect(toPostAnalysis(response())).toEqual({
      lifeEvent: "buying_home",
      relevance: 92,
      sensitivity: "low",
      shouldContact: true,
      reasoning: "First-person announcement of a first home.",
      draftReply: "Congrats on the keys! What room are you doing first?",
      model: "claude-opus-5-5",
      usage: {
        inputTokens: 120,
        outputTokens: 80,
        cacheWriteTokens: 0,
        cacheReadTokens: 700,
      },
    });
  });

  it("drops the draft when the model says not to contact", () => {
    const result = toPostAnalysis(
      response({ parsed_output: { ...output, should_contact: false } }),
    );
    expect(result.shouldContact).toBe(false);
    expect(result.draftReply).toBeNull();
  });

  it("does not mark a post for contact when there is no draft", () => {
    for (const draft_reply of [null, "   "]) {
      const result = toPostAnalysis(
        response({ parsed_output: { ...output, draft_reply } }),
      );
      expect(result.shouldContact).toBe(false);
      expect(result.draftReply).toBeNull();
    }
  });

  it("never contacts high-sensitivity posts, even if the model says to", () => {
    const result = toPostAnalysis(
      response({
        parsed_output: {
          ...output,
          life_event: "losing_parent",
          sensitivity: "high",
          should_contact: true,
          draft_reply: "I'm so sorry for your loss.",
        },
      }),
    );
    expect(result.shouldContact).toBe(false);
    expect(result.draftReply).toBeNull();
    // The post is still classified, so the team can see it flagged.
    expect(result.lifeEvent).toBe("losing_parent");
    expect(result.sensitivity).toBe("high");
  });

  it("throws a typed error when Claude declines", () => {
    expect(() => toPostAnalysis(response({ stop_reason: "refusal" }))).toThrow(
      AnalysisRefusedError,
    );
  });

  it("throws when the output was cut off or could not be parsed", () => {
    expect(() => toPostAnalysis(response({ stop_reason: "max_tokens" }))).toThrow();
    expect(() => toPostAnalysis(response({ parsed_output: null }))).toThrow();
  });
});
