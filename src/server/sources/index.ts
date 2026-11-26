import { blueskySource } from "./bluesky";
import type { Platform, SourceAdapter } from "./types";

/** Every platform the app can search. Add new adapters here. */
const adapters: SourceAdapter[] = [blueskySource];

export const availablePlatforms: Platform[] = adapters.map((a) => a.platform);

export function getSource(platform: Platform): SourceAdapter {
  const adapter = adapters.find((a) => a.platform === platform);
  if (!adapter) throw new Error(`No source adapter for platform "${platform}"`);
  return adapter;
}

export type { NormalizedPost, Platform, SourceAdapter } from "./types";
