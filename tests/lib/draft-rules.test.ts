import { describe, expect, it } from "vitest";

import {
  canApply,
  MAX_MESSAGE_LENGTH,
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
