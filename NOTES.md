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

**AI analysis: one structured call per post.**
Claude (`claude-opus-5-5`) gets one post and returns typed JSON: life event,
relevance 0-100, sensitivity, should_contact, a short reasoning for the reviewer
and the draft reply. Structured outputs plus a Zod schema mean the response is
validated, not parsed from free text. The enums come from the database schema so
they can't drift. It's a single call, not an agent: the steps are fixed, so an
agent loop would add cost and unpredictability for no gain.

- Effort is `low`: classifying one short post doesn't need deep reasoning, and
  it keeps each call around 2-4 seconds.
- Server-side fallbacks are on: if the model declines a request, the API retries
  it on a fallback model in the same call.
- The post text sits inside `<post>` tags and the prompt says to ignore any
  instructions in it (prompt injection from public posts).
- Our code enforces the key rule even if the model slips: no draft unless
  should_contact, and no should_contact without a draft.

**Outreach rules in the prompt.**
First touch is a genuine human reply: no insurance, products, links or "DM me".
Replies stay under 280 characters (Bluesky's limit is 300).

**High-sensitivity posts are never contacted.** Grief, serious illness and
financial distress are classified and shown to the team as flagged, but get no
draft. An insurer's outreach team should not approach someone in that state, and
a fixed rule is consistent where model judgement was not (see below). This means
"losing a parent" posts are found but never drafted; the alternative would be a
deterministic condolences-only draft, which is a business decision for Amanet.

**Results on live posts.** Celebrity news, ads (including a flooring company
targeting new homeowners), politics and pet posts were rejected with clear
reasons. First-home announcements scored 90-95 with specific, warm replies. Grief posts
are classified as losing_parent with high sensitivity and no draft.

**Pipeline: search and analysis are separate steps.**
`runSearch` queries every keyword on every platform in parallel (a failing query
doesn't stop the others), removes duplicates, skips posts too short to judge,
and saves authors, posts and links in one transaction. `analyzeNextBatch` then
analyzes 10 unanalyzed posts at a time, 5 calls in parallel (about 7 seconds per
batch). Batches keep every request well under the serverless time limit and let
the UI show progress. A failed post stays unanalyzed so it can be retried, and
the loop stops when a batch makes no progress, so one bad post can't loop
forever.

**Never pay twice for the same post.** Posts are upserted by (platform,
external_id) and only posts without an analysis are sent to Claude. Re-running a
19-post search analyzed 0 posts and took 0.1 seconds.

**More posts per keyword.** 25 instead of 5 raised the yield from 2 contactable
people out of 22 posts to 5 out of 19 for a first-home search. Among the
rejections: a competing insurance agency and a flooring company ad.

## Where AI helped

- Scaffolding the project, tooling and the Drizzle schema quickly.
- Writing the Bluesky adapter against the AT Protocol API and its unit tests.

## Where AI got things wrong

- The same borderline grief post (recent loss of both parents, miscarriage,
  debt) got a condolences draft on one run and "do not contact" on the next.
  Model judgement on borderline cases is not deterministic, so the rule is now
  fixed: high sensitivity is never contacted, enforced in the prompt and in
  code, with a unit test.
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
