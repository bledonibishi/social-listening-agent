import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-3xl items-center gap-6 px-4 py-3 text-sm">
        <Link href="/" className="font-semibold">
          Social Listening Agent
        </Link>
        <Link href="/" className="text-muted-foreground hover:text-foreground">
          Search
        </Link>
        <Link href="/review" className="text-muted-foreground hover:text-foreground">
          Review queue
        </Link>
        <span className="text-muted-foreground ml-auto hidden text-xs sm:inline">
          Nothing is sent automatically
        </span>
      </nav>
    </header>
  );
}
