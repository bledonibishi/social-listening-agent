import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | undefined;

export function getClient(): Anthropic {
  // Reads ANTHROPIC_API_KEY from the environment. A call normally takes a few
  // seconds; the SDK's default timeout is 10 minutes, far past the serverless
  // limit. 30s with 2 retries (with backoff, for 429/5xx/timeouts) bounds the
  // worst case for one post to about 1.5 minutes.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 2 });
  return client;
}
