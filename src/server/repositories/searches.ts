import { eq } from "drizzle-orm";

import { getDb } from "../db";
import { searches } from "../db/schema";
import type { Platform } from "../sources/types";

export type Search = typeof searches.$inferSelect;

export async function createSearch(input: {
  keywords: string[];
  platforms: Platform[];
}): Promise<Search> {
  const [search] = await getDb()
    .insert(searches)
    .values({ ...input, status: "running" })
    .returning();
  return search;
}

export async function completeSearch(id: string, error?: string): Promise<void> {
  await getDb()
    .update(searches)
    .set({
      status: error ? "failed" : "completed",
      error: error ?? null,
      completedAt: new Date(),
    })
    .where(eq(searches.id, id));
}

export async function getSearch(id: string): Promise<Search | undefined> {
  const [search] = await getDb().select().from(searches).where(eq(searches.id, id));
  return search;
}
