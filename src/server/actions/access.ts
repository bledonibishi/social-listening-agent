"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_MAX_AGE,
  accessToken,
  isCorrectPassword,
} from "../access/token";

export type LoginState = { error: string | null };

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  if (!isCorrectPassword(String(formData.get("password") ?? ""))) {
    return { error: "Wrong password." };
  }

  (await cookies()).set(ACCESS_COOKIE, accessToken(), {
    httpOnly: true, // not readable by JavaScript in the page
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_COOKIE_MAX_AGE,
  });

  redirect(safeNextPath(formData.get("next")));
}

/** Only allow redirects back into this app, never to another site. */
function safeNextPath(next: FormDataEntryValue | null): string {
  const path = typeof next === "string" ? next : "";
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
}
