import { describe, expect, it } from "vitest";

import { AnalysisRefusedError } from "../../src/server/ai/analyze";
import { CONDOLENCE_PROMPT, toCondolence } from "../../src/server/ai/condolence";

describe("toCondolence", () => {
  it("returns the trimmed message", () => {
    expect(
      toCondolence({
        stop_reason: "end_turn",
        parsed_output: { message: "  I'm so sorry about your dad.  " },
      }),
    ).toBe("I'm so sorry about your dad.");
  });

  it("throws on a refusal, a cut-off answer or an empty message", () => {
    expect(() => toCondolence({ stop_reason: "refusal", parsed_output: null })).toThrow(
      AnalysisRefusedError,
    );
    expect(() =>
      toCondolence({ stop_reason: "max_tokens", parsed_output: null }),
    ).toThrow(/cut off/);
    expect(() =>
      toCondolence({ stop_reason: "end_turn", parsed_output: { message: "   " } }),
    ).toThrow(/no message/);
  });
});

describe("CONDOLENCE_PROMPT", () => {
  it("rules out any sales angle", () => {
    expect(CONDOLENCE_PROMPT).toMatch(/Never mention insurance/);
    expect(CONDOLENCE_PROMPT).toMatch(/No advice, no questions/);
  });
});
