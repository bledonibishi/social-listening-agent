"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { requestCondolenceAction } from "@/server/actions/drafts";

/**
 * For grief posts, which never get a message automatically: the reviewer can
 * ask for a sympathy-only message, which then goes through the normal review.
 */
export function CondolenceButton({ postId }: { postId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function request() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await requestCondolenceAction(postId);
        if (!result.ok) setError(result.error);
      } catch {
        setError("Couldn't write a message. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="space-y-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={request}>
        {pending && <LoaderCircle className="animate-spin" aria-hidden />}
        {pending ? "Writing…" : "Write a condolence message"}
      </Button>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
