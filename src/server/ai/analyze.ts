import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { ParsedBetaMessage } from "@anthropic-ai/sdk/lib/beta-parser";

import * as Sentry from "@sentry/nextjs";

import type { NormalizedPost } from "../sources/types";
import { getClient } from "./client";
import { toTokenUsage, type ApiUsage, type TokenUsage } from "./cost";
import { buildPostMessage, SYSTEM_PROMPT } from "./prompts";
import { postAnalysisSchema, type PostAnalysisOutput } from "./schema";

export const ANALYSIS_MODEL = "claude-haiku-5-5";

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
  usage: TokenUsage;
}

/** Thrown when Claude declines to analyze a post (stop_reason "refusal"). */
export class AnalysisRefusedError extends Error {}

/**
 * Asks Claude to classify one post and draft a reply. `model` exists for the
 * eval, to compare models on the same posts; the app always uses the default.
 */
export async function analyzePost(
  post: NormalizedPost,
  model: string = ANALYSIS_MODEL,
): Promise<PostAnalysis> {
  // A span per call with the standard gen_ai attributes, so Sentry's AI view
  // shows latency, tokens and model. Never the post text (privacy).
  return Sentry.startSpan(
    {
      op: "gen_ai.chat",
      name: `chat ${model}`,
      attributes: {
        "gen_ai.system": "anthropic",
        "gen_ai.request.model": model,
      },
    },
    async (span) => {
      const analysis = await callClaude(post, model);
      span.setAttributes({
        "gen_ai.response.model": analysis.model,
        "gen_ai.usage.input_tokens":
          analysis.usage.inputTokens +
          analysis.usage.cacheWriteTokens +
          analysis.usage.cacheReadTokens,
        "gen_ai.usage.input_tokens.cached": analysis.usage.cacheReadTokens,
        "gen_ai.usage.output_tokens": analysis.usage.outputTokens,
      });
      return analysis;
    },
  );
}

async function callClaude(post: NormalizedPost, model: string): Promise<PostAnalysis> {
  const response = await getClient().beta.messages.parse({
    model,
    max_tokens: 16000,
    // Classifying one short post doesn't need deep reasoning; low effort keeps
    // each call fast and cheap.
    output_config: { effort: "low", format: betaZodOutputFormat(postAnalysisSchema) },
    // If the model declines a request, the API retries it on a fallback model
    // in the same call instead of failing. Haiku has no server-side fallback.
    ...(model.startsWith("claude-haiku")
      ? {}
      : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    // The system prompt is the same for every post, so it's cached: later calls
    // within 5 minutes read it at a fraction of the input price.
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: buildPostMessage(post) }],
  });

  return toPostAnalysis(response);
}

/** Checks the response and maps it to our shape. Kept separate so it can be unit tested. */
export function toPostAnalysis(
  response: Pick<
    ParsedBetaMessage<PostAnalysisOutput>,
    "stop_reason" | "parsed_output" | "model"
  > & { usage: ApiUsage },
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
    usage: toTokenUsage(response.usage),
  };
}
