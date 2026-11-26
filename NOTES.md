# Notes

A running log of decisions and lessons, used for the final write-up.

## Decisions

**One Next.js app instead of a separate backend.**
The UI and the backend live in one codebase and one deploy. All external API
calls, AI calls and database access run on the server (`src/server/`), so no
secrets reach the browser. A separate NestJS/Express service would add a second
deploy, CORS and more code to maintain, with no benefit at this scope. The
server code is layered so it could be moved into its own service later.

**PostgreSQL (Neon) with Drizzle.**
The data is relational: searches find posts, posts belong to authors, posts get
an analysis and drafts. Postgres gives unique constraints for de-duplication,
JSONB for raw API payloads, and check constraints. Drizzle keeps the schema in
TypeScript and generates readable SQL migrations.

**Schema choices.**

- `posts` are unique per `(platform, external_id)`: a post found by several
  searches is stored, and analyzed by the AI, only once.
- `analyses` are separate from `drafts`, so a reply can be regenerated without
  re-classifying the post.
- `drafts.body` (what the AI wrote) is never overwritten; reviewer changes go in
  `edited_body`. This shows how often people rewrite the AI's drafts.
- Draft status: `pending -> approved/rejected -> sent`. "Sent" is set by a
  person after they send the message themselves. The app has no send function.

**Bluesky as the first source.**
The brief requires public data or official APIs. Reddit now requires approval
for API access and X's API is paid, so scraping either would break the rules.
Bluesky has an official, free search API and native hashtags. Every platform
sits behind one `SourceAdapter` interface, so adding one means one new file.

**Bluesky login.**
Uses an App Password, not the account password, so it can be revoked on its
own. The session token is cached for an hour because logins are rate-limited.

**Keyword search alone is not enough.**
First live searches returned celebrity news and ads for `#newbaby`. Keyword
search finds candidates; the AI step decides which ones are real life events.

## Where AI helped

- Scaffolding the project, tooling and the Drizzle schema quickly.
- Writing the Bluesky adapter against the AT Protocol API and its unit tests.

## Where AI got things wrong

- The AI-generated Neon setup added object storage (an S3 bucket, 4 packages
  and a health check) that this app never uses. Removed it.
- Wrote a script with top-level `await`, which fails because the project isn't
  an ES module. Wrapped it in a `main()` function.
- Installed Vitest 5 without noticing it needs newer Node type definitions than
  the scaffold had. Fixed by matching `@types/node` to Node 22.
- Set up `typecheck` as plain `tsc`, which only passed locally because Next.js
  had already generated route types (like `LayoutProps`) into `.next/`. The
  first CI run on a fresh checkout caught it. Fixed by running `next typegen`
  before `tsc`.

## Ideas for later

- Separate Neon database branches for preview deployments, so testing never
  touches production data.
- More sources: Reddit once API access is approved, Hacker News, Mastodon.
