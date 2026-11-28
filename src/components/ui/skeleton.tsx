import { cn } from "cn";
import type { ComponentProps } from "react";

/** A grey placeholder shown while content loads. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn("bg-muted animate-pulse rounded-md", className)}
      {...props}
    />
  );
}

/** Placeholder shaped like a post card. */
export function CardSkeleton() {
  return (
    <div className="space-y-3 rounded-xl border p-6">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}
