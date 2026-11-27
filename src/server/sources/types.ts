import type { platformEnum } from "../db/schema";

export type Platform = (typeof platformEnum.enumValues)[number];

/** A post from any platform, mapped to the shape the rest of the app uses. */
export interface NormalizedPost {
  platform: Platform;
  /** The platform's own ID for the post. Unique per platform. */
  externalId: string;
  /** Public link to the post, so a person can open it and reply themselves. */
  url: string;
  text: string;
  postedAt: Date | null;
  author: {
    handle: string;
    displayName: string | null;
    profileUrl: string | null;
  };
  /** The original API object, stored for debugging and re-processing. */
  raw: unknown;
}

export interface SearchOptions {
  /** Maximum number of posts to return for this keyword. */
  limit: number;
  /** Only return posts made after this time, if the platform supports it. */
  since?: Date;
}

/**
 * One platform we can search. Adding a platform means writing one adapter
 * that implements this interface and registering it in ./index.ts.
 */
export interface SourceAdapter {
  platform: Platform;
  search(keyword: string, options: SearchOptions): Promise<NormalizedPost[]>;
}
