import { cookies } from "next/headers";

import { ACCESS_COOKIE, hasValidAccessCookie } from "./token";

/**
 * Call at the top of every Server Action. Actions are plain POST requests that
 * anyone can send, so they must not rely on proxy.ts alone.
 */
export async function requireAccess(): Promise<void> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!hasValidAccessCookie(cookie)) {
    throw new Error("Unauthorized");
  }
}

/** For UI that should only render for someone who is logged in. */
export async function hasAccess(): Promise<boolean> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  return hasValidAccessCookie(cookie);
}
