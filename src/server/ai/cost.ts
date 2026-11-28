/**
 * Token usage of one AI call and its estimated price. Prices are Anthropic's
 * list prices in USD per million tokens; update them here if they change.
 * Cache writes (5-minute TTL) cost 1.25x input, cache reads much less.
 */
export interface TokenUsage {
  /** Input tokens that were neither written to nor read from the cache. */
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
}

const PRICES_PER_MILLION: Record<
  string,
  { input: number; output: number; cacheWrite: number; cacheRead: number }
> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  // For comparing models in the eval.
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
};

/** Estimated cost in USD, or null for a model without a known price (e.g. a fallback). */
export function estimateCostUsd(usage: TokenUsage, model: string): number | null {
  const price = PRICES_PER_MILLION[model];
  if (!price) return null;
  return (
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheWriteTokens * price.cacheWrite +
      usage.cacheReadTokens * price.cacheRead) /
    1_000_000
  );
}

/** The fields of an API response's usage block that we read. */
export interface ApiUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

/** Reads the usage block of an API response into our shape. */
export function toTokenUsage(usage: ApiUsage): TokenUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  };
}
