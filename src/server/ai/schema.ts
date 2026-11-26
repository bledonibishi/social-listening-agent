import { z } from "zod";

import { lifeEventEnum, sensitivityEnum } from "../db/schema";

/**
 * What Claude must return for each post. The API enforces this shape
 * (structured outputs), and the SDK validates it again with Zod.
 * The enums come from the database schema, so the two can't drift apart.
 */
export const postAnalysisSchema = z.object({
  life_event: z.enum(lifeEventEnum.enumValues),
  relevance: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe(
      "How clearly the author is personally going through a life event we target.",
    ),
  sensitivity: z.enum(sensitivityEnum.enumValues),
  should_contact: z.boolean(),
  reasoning: z
    .string()
    .describe("One or two sentences explaining the scores, for the reviewer."),
  draft_reply: z
    .string()
    .nullable()
    .describe("The suggested message, or null when should_contact is false."),
});

export type PostAnalysisOutput = z.infer<typeof postAnalysisSchema>;
