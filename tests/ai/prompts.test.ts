import { describe, expect, it } from "vitest";

import { buildPostMessage } from "../../src/server/ai/prompts";
import type { NormalizedPost } from "../../src/server/sources/types";

const post: NormalizedPost = {
  platform: "bluesky",
  externalId: "at://did:plc:abc/app.bsky.feed.post/1",
  url: "https://bsky.app/profile/jane.bsky.social/post/1",
  text: "We closed on our first house!",
  postedAt: new Date("2026-11-20T10:00:00Z"),
  author: { handle: "jane.bsky.social", displayName: "Jane", profileUrl: null },
  raw: {},
};

describe("buildPostMessage", () => {
  it("includes the platform, author, post date, today's date and the post inside <post> tags", () => {
    expect(buildPostMessage(post, new Date("2026-11-26T09:00:00Z"))).toBe(
      [
        "Platform: bluesky",
        "Author: Jane (@jane.bsky.social)",
        "Posted: 2026-11-20",
        "Today: 2026-11-26",
        "",
        "<post>",
        "We closed on our first house!",
        "</post>",
      ].join("\n"),
    );
  });

  it("handles a missing display name and date", () => {
    const message = buildPostMessage({
      ...post,
      postedAt: null,
      author: { ...post.author, displayName: null },
    });
    expect(message).toContain("Author: @jane.bsky.social");
    expect(message).toContain("Posted: unknown");
  });
});
