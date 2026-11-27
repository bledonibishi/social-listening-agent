import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { ParsedBetaMessage } from "@anthropic-ai/sdk/lib/beta-parser";

import type { NormalizedPost } from "../sources/types";
import { buildPostMessage, SYSTEM_PROMPT } from "./prompts";
import { postAnalysisSchema, type PostAnalysisOutput } from "./schema";

export const ANALYSIS_MODEL = "claude-opus-5-5";

/** The analysis in the shape the rest of the app (and the database) uses. */
export interface PostAnalysis {
  lifeEvent: PostAnalysisOutput["life_event"];
  relevance: number;
  sensitivity: PostAnalysisOutput["sensitivity"];
  shouldContact: boolean;
  reasoning: string;
  draftReply: string | null;
  /** The model that actually produced the answer (may be a fallback model). */
  model: string;
}

/** Thrown when Claude declines to analyze a post (stop_reason "refusal"). */
export class AnalysisRefusedError extends Error {}

let client: Anthropic | undefined;

function getClient(): Anthropic {
  // Reads ANTHROPIC_API_KEY from the environment. A call normally takes a few
  // seconds; the SDK's default timeout is 10 minutes, far past the serverless
  // limit. 30s with 2 retries (with backoff, for 429/5xx/timeouts) bounds the
  // worst case for one post to about 1.5 minutes.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 2 });
  return client;
}

/** Asks Claude to classify one post and draft a reply. */
export async function analyzePost(post: NormalizedPost): Promise<PostAnalysis> {
  const response = await getClient().beta.messages.parse({
    model: ANALYSIS_MODEL,
    max_tokens: 16000,
    // Classifying one short post doesn't need deep reasoning; low effort keeps
    // each call fast and cheap.
    output_config: { effort: "low", format: betaZodOutputFormat(postAnalysisSchema) },
    // If the model declines a request, the API retries it on a fallback model
    // in the same call instead of failing.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildPostMessage(post) }],
  });

  return toPostAnalysis(response);
}

/** Checks the response and maps it to our shape. Kept separate so it can be unit tested. */
export function toPostAnalysis(
  response: Pick<
    ParsedBetaMessage<PostAnalysisOutput>,
    "stop_reason" | "parsed_output" | "model"
  >,
): PostAnalysis {
  if (response.stop_reason === "refusal") {
    throw new AnalysisRefusedError("Claude declined to analyze this post");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Analysis was cut off (max_tokens reached)");
  }

  const output = response.parsed_output;
  if (!output) {
    throw new Error("Claude returned no parsable analysis");
  }

  // Enforce the rules even if the model slips:
  // - never contact high-sensitivity posts (grief, distress), so the same post
  //   can't get a draft on one run and none on the next;
  // - a draft only when we should contact, and "contact" only with a draft.
  // Length is not enforced here; the reviewer sees a character counter.
  const mayContact = output.should_contact && output.sensitivity !== "high";
  const draft = mayContact ? output.draft_reply?.trim() || null : null;

  return {
    lifeEvent: output.life_event,
    relevance: output.relevance,
    sensitivity: output.sensitivity,
    shouldContact: draft !== null,
    reasoning: output.reasoning,
    draftReply: draft,
    model: response.model,
  };
}
