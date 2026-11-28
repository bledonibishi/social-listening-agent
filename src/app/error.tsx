"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

// Shown inside the layout (the menu stays) when a page fails to render, for
// example if the database is briefly unreachable.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <section className="space-y-3 rounded-lg border p-6">
      <h1 className="text-lg font-semibold">This page couldn&apos;t load</h1>
      <p className="text-muted-foreground text-sm">
        Something went wrong on our side. It has been reported. Your searches and messages
        are saved.
      </p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => retry()}>
          Try again
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link href="/">Back to search</Link>
        </Button>
      </div>
    </section>
  );
}
