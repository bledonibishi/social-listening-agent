import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  accessToken,
  hasValidAccessCookie,
  isCorrectPassword,
} from "../../src/server/access/token";

// Generated per run, so no password-like value is hardcoded in the repo
// (secret scanners flag those even in tests).
const password = randomUUID();

afterEach(() => vi.unstubAllEnvs());

describe("access token", () => {
  it("lets everyone in when no password is configured", () => {
    vi.stubEnv("APP_PASSWORD", "");
    expect(hasValidAccessCookie(undefined)).toBe(true);
  });

  it("requires the right cookie when a password is set", () => {
    vi.stubEnv("APP_PASSWORD", password);
    expect(hasValidAccessCookie(undefined)).toBe(false);
    expect(hasValidAccessCookie("wrong")).toBe(false);
    expect(hasValidAccessCookie(accessToken())).toBe(true);
  });

  it("never puts the password itself in the cookie", () => {
    vi.stubEnv("APP_PASSWORD", password);
    expect(accessToken()).not.toContain(password);
  });

  it("invalidates old cookies when the password changes", () => {
    vi.stubEnv("APP_PASSWORD", randomUUID());
    const oldCookie = accessToken();
    vi.stubEnv("APP_PASSWORD", randomUUID());
    expect(hasValidAccessCookie(oldCookie)).toBe(false);
  });

  it("checks the password", () => {
    vi.stubEnv("APP_PASSWORD", password);
    expect(isCorrectPassword(password)).toBe(true);
    expect(isCorrectPassword(password.slice(0, -1))).toBe(false);
    expect(isCorrectPassword("")).toBe(false);
  });
});
