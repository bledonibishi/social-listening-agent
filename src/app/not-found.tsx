import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="space-y-3 rounded-lg border p-6">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="text-muted-foreground text-sm">
        This search or page doesn&apos;t exist, or it was deleted.
      </p>
      <Button size="sm" variant="outline" asChild>
        <Link href="/">Back to search</Link>
      </Button>
    </section>
  );
}
