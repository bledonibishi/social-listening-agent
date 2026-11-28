"use client";

import { Children, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

/**
 * Shows the first few items and a button for the next batch. The items are
 * already rendered on the server (a search has at most 125 posts), so this
 * only limits how many cards are on screen at once.
 */
export function ShowMore({
  children,
  step = 10,
}: {
  children: ReactNode;
  step?: number;
}) {
  const items = Children.toArray(children);
  const [visible, setVisible] = useState(step);
  const left = items.length - visible;

  return (
    <>
      {items.slice(0, visible)}
      {left > 0 && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => setVisible((n) => n + step)}
        >
          Show {Math.min(step, left)} more ({left} left)
        </Button>
      )}
    </>
  );
}
