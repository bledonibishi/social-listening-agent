import { NextResponse, type NextRequest } from "next/server";

import { ACCESS_COOKIE, hasValidAccessCookie } from "@/server/access/token";

/** Sends anyone without the access cookie to the login page. */
export function proxy(request: NextRequest) {
  if (hasValidAccessCookie(request.cookies.get(ACCESS_COOKIE)?.value)) {
    return NextResponse.next();
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except the login page and static files (otherwise CSS and JS
  // would be blocked too).
  matcher: ["/((?!login|_next/static|_next/image|favicon.ico).*)"],
};
