"use client";

import { LoaderCircle, Search } from "lucide-react";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keywordSuggestions } from "@/lib/labels";
import { startSearchAction, type StartSearchState } from "@/server/actions/search";

export function SearchForm() {
  const [state, formAction, pending] = useActionState<StartSearchState, FormData>(
    startSearchAction,
    { error: null },
  );
  const [keywords, setKeywords] = useState("");

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <Input
              name="keywords"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Phrases or hashtags, separated by commas"
              aria-label="Phrases or hashtags to search for"
              className="h-11 pl-9"
              disabled={pending}
            />
          </div>
          <Button type="submit" className="h-11 px-5" disabled={pending}>
            {pending && <LoaderCircle className="animate-spin" aria-hidden />}
            {pending ? "Searching…" : "Search Bluesky"}
          </Button>
        </div>
        {state.error && <p className="text-destructive text-sm">{state.error}</p>}
      </div>

      {/* Each life event fills the search with phrases people use to share it. */}
      <div className="grid gap-2 sm:grid-cols-3">
        {keywordSuggestions.map((event) => {
          const value = event.keywords.join(", ");
          const selected = keywords === value;
          return (
            <button
              key={event.label}
              type="button"
              onClick={() => setKeywords(value)}
              disabled={pending}
              aria-pressed={selected}
              className={`hover:border-foreground/40 focus-visible:ring-ring space-y-1 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2 disabled:opacity-50 ${
                selected ? "border-foreground bg-muted/50" : ""
              }`}
            >
              <span className="block text-sm font-medium">{event.label}</span>
              <span className="text-muted-foreground block text-xs">
                {event.keywords.join(" · ")}
              </span>
            </button>
          );
        })}
      </div>
    </form>
  );
}
