"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { analyzeBatchAction } from "@/server/actions/search";

interface Progress {
  total: number;
  remaining: number;
  failed: number;
}

/**
 * Drives the analysis: calls the server one batch at a time until every post
 * is analyzed, refreshing the page after each batch so results appear as they
 * come in.
 */
export function AnalysisProgress({
  searchId,
  initial,
}: {
  searchId: string;
  initial: Progress;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  // React runs effects twice in development; make sure only one loop runs.
  const started = useRef(false);

  const run = useCallback(async () => {
    setError(null);
    try {
      for (;;) {
        const batch = await analyzeBatchAction(searchId);
        setProgress({
          total: batch.total,
          remaining: batch.remaining,
          failed: batch.failed,
        });
        router.refresh();
        // Failed posts are retried by later batches until they run out of
        // attempts, so `remaining` always reaches 0. The second check is a
        // safety net: stop if a batch found nothing to do.
        if (batch.remaining === 0 || batch.analyzed + batch.failed === 0) break;
      }
    } catch (e) {
      console.error(e);
      // Progress is saved per post, so trying again continues where it stopped.
      setError("Analysis stopped because of an error.");
    }
  }, [searchId, router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
  }, [run]);

  const done = progress.total - progress.remaining;
  const percent = progress.total ? Math.round((done / progress.total) * 100) : 100;

  if (progress.remaining === 0) return null;

  return (
    <div className="space-y-2 rounded-lg border p-4">
      <div className="flex justify-between text-sm">
        <span>Analyzing posts with AI…</span>
        <span className="text-muted-foreground">
          {done} / {progress.total}
        </span>
      </div>
      <div className="bg-muted h-2 overflow-hidden rounded-full">
        <div
          className="bg-primary h-full transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      {progress.failed > 0 && (
        <p className="text-muted-foreground text-xs">
          {progress.failed} post(s) failed in the last batch and will be retried
          automatically.
        </p>
      )}
      {error && (
        <div className="flex items-center gap-3">
          <p className="text-destructive text-sm">{error}</p>
          <Button size="sm" variant="outline" onClick={run}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
