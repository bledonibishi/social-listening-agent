import { createHmac, timingSafeEqual } from "node:crypto";

// Simple shared-password access for the demo. Used by proxy.ts and by every
// Server Action. Kept free of Next.js imports so the proxy can use it too.

export const ACCESS_COOKIE = "sla_access";
export const ACCESS_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** With no APP_PASSWORD set (local development), the app is open. */
export function isAccessRequired(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

/**
 * The cookie value proving the password was entered: an HMAC derived from the
 * password, so the password itself is never stored in the browser. Changing
 * APP_PASSWORD invalidates every existing cookie.
 */
export function accessToken(): string {
  return createHmac("sha256", process.env.APP_PASSWORD ?? "")
    .update("social-listening-agent:access")
    .digest("hex");
}

export function hasValidAccessCookie(cookieValue: string | undefined): boolean {
  if (!isAccessRequired()) return true;
  return cookieValue !== undefined && safeEqual(cookieValue, accessToken());
}

export function isCorrectPassword(input: string): boolean {
  return safeEqual(input, process.env.APP_PASSWORD ?? "");
}

// Constant-time comparison, so response timing doesn't leak how much matched.
// Hashing first gives both sides the same length, which timingSafeEqual needs.
function safeEqual(a: string, b: string): boolean {
  const hash = (s: string) => createHmac("sha256", "compare").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}
