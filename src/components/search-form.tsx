"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { keywordSuggestions } from "@/lib/labels";
import { startSearchAction, type StartSearchState } from "@/server/actions/search";

export function SearchForm() {
  const [state, formAction, pending] = useActionState<StartSearchState, FormData>(
    startSearchAction,
    { error: null },
  );
  const [keywords, setKeywords] = useState("");

  function addKeyword(keyword: string) {
    const current = keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    if (!current.includes(keyword)) setKeywords([...current, keyword].join(", "));
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="keywords">Keywords or hashtags</Label>
        <div className="flex gap-2">
          <Input
            id="keywords"
            name="keywords"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="e.g. bought our first house, #newbaby"
            disabled={pending}
          />
          <Button type="submit" disabled={pending}>
            {pending ? "Searching…" : "Search"}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          Separate with commas. Up to 5. Searches public Bluesky posts.
        </p>
        {state.error && <p className="text-destructive text-sm">{state.error}</p>}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Suggestions</p>
        <div className="space-y-2">
          {keywordSuggestions.map((group) => (
            <div key={group.label} className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground w-36 text-xs">{group.label}</span>
              {group.keywords.map((keyword) => (
                <Button
                  key={keyword}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => addKeyword(keyword)}
                  disabled={pending}
                >
                  + {keyword}
                </Button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
