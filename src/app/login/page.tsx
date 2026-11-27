import { Suspense } from "react";

import { LoginForm } from "./login-form";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <section className="mx-auto max-w-sm space-y-4 pt-12">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="text-muted-foreground text-sm">
        Enter the access password to continue.
      </p>
      <Suspense>
        {searchParams.then(({ next }) => (
          <LoginForm next={typeof next === "string" ? next : "/"} />
        ))}
      </Suspense>
    </section>
  );
}
