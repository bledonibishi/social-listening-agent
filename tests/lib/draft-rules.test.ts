import { describe, expect, it } from "vitest";

import {
  canApply,
  MAX_MESSAGE_LENGTH,
  draftWarnings,
  isOpen,
  messageToSend,
  prepareEditedBody,
} from "../../src/lib/draft-rules";

describe("canApply", () => {
  it("follows the review workflow", () => {
    expect(canApply("approve", "pending")).toBe(true);
    expect(canApply("reject", "pending")).toBe(true);
    expect(canApply("markSent", "approved")).toBe(true);
    expect(canApply("reopen", "approved")).toBe(true);
    expect(canApply("reopen", "rejected")).toBe(true);
  });

  it("blocks moves that skip review or undo a sent message", () => {
    expect(canApply("markSent", "pending")).toBe(false);
    expect(canApply("approve", "sent")).toBe(false);
    expect(canApply("reopen", "sent")).toBe(false);
    expect(canApply("reject", "approved")).toBe(false);
  });
});

describe("prepareEditedBody", () => {
  it("stores nothing when the reviewer didn't change the text", () => {
    expect(prepareEditedBody("Congrats!", "  Congrats!  ")).toEqual({ editedBody: null });
  });

  it("stores the trimmed edit when the text changed", () => {
    expect(prepareEditedBody("Congrats!", " Congrats on the keys! ")).toEqual({
      editedBody: "Congrats on the keys!",
    });
  });

  it("rejects empty and too long messages", () => {
    expect(prepareEditedBody("Hi", "   ")).toHaveProperty("error");
    expect(prepareEditedBody("Hi", "x".repeat(MAX_MESSAGE_LENGTH + 1))).toHaveProperty(
      "error",
    );
    expect(prepareEditedBody("Hi", "x".repeat(MAX_MESSAGE_LENGTH))).toHaveProperty(
      "editedBody",
    );
  });
});

describe("messageToSend", () => {
  it("uses the reviewer's edit when there is one, otherwise the AI draft", () => {
    expect(messageToSend({ body: "AI text", editedBody: "  Edited text " })).toBe(
      "Edited text",
    );
    expect(messageToSend({ body: " AI text ", editedBody: null })).toBe("AI text");
  });
});

describe("draftWarnings", () => {
  it("flags links and sales words", () => {
    expect(draftWarnings("Congrats! See example.com for tips")).toEqual([
      "Contains a link",
    ]);
    expect(draftWarnings("Congrats! Want a quote on home insurance?")).toEqual([
      "Mentions “quote”, which can read as a sales pitch",
    ]);
  });

  it("stays quiet on a normal personal note", () => {
    expect(draftWarnings("Congrats on the keys! Enjoy the first night there.")).toEqual(
      [],
    );
  });
});

describe("isOpen", () => {
  it("counts only messages someone still has to act on", () => {
    expect(isOpen("pending")).toBe(true);
    expect(isOpen("approved")).toBe(true);
    expect(isOpen("sent")).toBe(false);
    expect(isOpen("rejected")).toBe(false);
  });
});
