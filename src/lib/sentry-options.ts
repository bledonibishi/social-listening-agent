// Sentry options shared by the browser, server and edge setups.
//
// Posts contain personal data (Bluesky handles, what people wrote about their
// lives), so Sentry gets errors and timings but not content: no AI prompts or
// outputs, no database query values, no request bodies, no local variables,
// no user identity. Events carry IDs (post, search) that point back to our own
// database instead.

const isDevelopment = process.env.NODE_ENV === "development";

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // Vercel sets NEXT_PUBLIC_VERCEL_ENV to production, preview or development.
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  // Every trace locally so it can be checked; 10% in production to stay within
  // the free quota, except AI work, which is always traced so Sentry's AI view
  // shows every call's latency and tokens.
  tracesSampler: ({
    name,
    inheritOrSampleWith,
  }: {
    name: string;
    inheritOrSampleWith: (fallbackRate: number) => number;
  }) => {
    // Sentry decides when a request starts, when a Server Action is still just
    // named "POST" (not "analyzeBatch"). Server Actions are where the AI and
    // database work happens, so every POST is traced; pages stay at 10%.
    if (isDevelopment || name.startsWith("POST")) return 1.0;
    return inheritOrSampleWith(0.1);
  },
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpBodies: [],
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
    stackFrameVariables: false,
  },
};
