import * as Sentry from "@sentry/nextjs";

// Runs once when a server instance starts, before it handles requests.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Errors thrown in Server Components, Server Actions, route handlers and the proxy.
export const onRequestError = Sentry.captureRequestError;
