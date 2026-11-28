"use server";

import * as Sentry from "@sentry/nextjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAccess } from "../access/require-access";
import { analyzeNextBatch, type BatchResult } from "../services/analysis";
import { checkSearchQuota, runSearch } from "../services/search";

export type StartSearchState = { error: string | null };

/** Form action: run a search, then go to its page, where analysis starts. */
export async function startSearchAction(
  _previous: StartSearchState,
  formData: FormData,
): Promise<StartSearchState> {
  await requireAccess();
  // Keywords arrive as one comma- or newline-separated string.
  const keywords = String(formData.get("keywords") ?? "")
    .split(/[,\n]/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (keywords.length === 0) {
    return { error: "Enter at least one keyword or hashtag." };
  }
  const overQuota = await checkSearchQuota();
  if (overQuota) return { error: overQuota };

  let searchId: string;
  try {
    ({ searchId } = await Sentry.withServerActionInstrumentation(
      "startSearch",
      // Links the browser and server traces. No form data or response is
      // attached.
      { headers: await headers() },
      () => runSearch({ keywords, platforms: ["bluesky"] }),
    ));
  } catch (error) {
    console.error("Search failed", error);
    // Caught here to show a friendly message, so report it explicitly.
    Sentry.captureException(error, { tags: { stage: "search" } });
    return { error: "The search failed. Please try again in a moment." };
  }
  // redirect() works by throwing, so it must stay outside the try/catch.
  redirect(`/searches/${searchId}`);
}

/** Analyzes the next batch of a search's posts. Called repeatedly by the progress UI. */
export async function analyzeBatchAction(searchId: string): Promise<BatchResult> {
  await requireAccess();
  const id = z.uuid().parse(searchId);
  return Sentry.withServerActionInstrumentation(
    "analyzeBatch",
    { headers: await headers() },
    () => analyzeNextBatch(id),
  );
}
