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
a fixed rule is consistent where model judgement was not (see below).

**Grief: condolence messages only on request.** "Losing a parent" is one of the
four events in the brief, and Amanet left the decision to me. Grief posts are
found and shown with "no message is suggested automatically". A reviewer can
click "Write a condolence message", which uses a separate prompt: sympathy
only, specific to the post, no advice or questions, and never a mention of
insurance, products or any follow-up. The message then goes through the same
review as any other. So all four events are covered, but for grief a person
decides first whether reaching out is appropriate at all. `drafts.post_id` is
now unique, so a double click or two reviewers can't create two messages.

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

**UI: three pages, Server Actions for every change.**
`/` searches (with suggested phrases per life event, since phrasing matters a
lot), `/searches/[id]` shows progress while batches run and then the people to
contact first, and `/review` lists drafts by status. Every change (start a
search, analyze a batch, approve, reject, mark sent) is a Server Action that
validates its input with Zod.

**Next.js 16 Cache Components.** With `cacheComponents` on, a component that
reads fresh database data must call `connection()` and sit inside `<Suspense>`.
Otherwise Next.js may run the query at build time and freeze stale data into
the page. Pages build as partial prerenders: a static shell plus streamed data.

**Draft workflow in one place.** pending -> approved -> sent, pending ->
rejected, approved/rejected -> pending. The rules live in `src/lib/draft-rules.ts`
so the browser (which buttons to show) and the server (enforcement) share them.
The update only applies if the draft is still in an allowed status, in one SQL
statement, so two reviewers can't both act on the same draft. The AI's original
text is never overwritten; edits go in `edited_body`.

**Access password.** `APP_PASSWORD` protects the whole app: `proxy.ts` redirects
to `/login`, which sets an httpOnly cookie holding an HMAC derived from the
password (never the password itself). Every Server Action checks access too,
because actions are plain POST requests that don't have to go through the page.
A shared password is enough for a demo; real user accounts are a next step.

**Only recent posts (60 days).** Testing showed a year-old "we got the keys"
post scored 88 and got a draft: the AI saw the post date but not today's date,
so it couldn't tell the post was old. Two fixes: posts older than 60 days are
dropped in code before analysis (a deterministic rule that also saves AI calls),
and the message now includes today's date so the AI can judge recency inside
that window. The filter lives in `isWorthAnalyzing`, so it applies to every
source. Sources that support it also get a `since` date (Bluesky does), so the
25-post limit isn't spent on posts we'd throw away.

**Timeouts on every outside call.** The Anthropic SDK waits up to 10 minutes
by default and `fetch` waits forever, both far past the serverless limit. Claude
calls now time out after 30s (2 retries with backoff), Bluesky calls after 10s.
A stuck call fails that one post or keyword; the rest of the batch continues.

**Failed analyses are recorded and capped.** A failed search was saved with
its error, but a failed analysis only went to the logs, and a post that always
failed was retried (and paid for) on every visit. Posts now have
`analysis_attempts` and `last_analysis_error`. Each failure adds an attempt and
saves the error; later batches retry automatically, and after 3 attempts the
post is skipped and the reason is shown on its card. Every batch either
analyzes a post or uses up an attempt, so the loop always ends. Tested by
running a search with an invalid API key: 3 batches, then all 5 posts skipped
with the 401 error saved.

Known limits, accepted for now: two open tabs on the same search both run the
analysis loop (the database stays correct, but the AI calls are paid twice).

**AI cost: measured, cached and capped.** Each analysis stores its token usage
(`analyses.input_tokens` etc.), and the search page shows the estimated cost.
The system prompt is cached: it's about 1,500 tokens with the output schema,
above Opus 5.5's 512-token minimum (I first assumed it was too short; checking
the docs proved that wrong). Measured on live posts: the first call costs
$0.0096, later ones $0.0022-0.0029, about 70% less, and a 125-post search about
$0.30. Each AI call is also a Sentry span with the standard `gen_ai.*`
attributes (model, tokens, latency, no text), and AI work is always traced.
Searches are capped at 20 per hour across the app, so a leaked password can't
run up the bill. Langfuse and Helicone were considered; they would add a vendor
that receives post text, and Sentry was already in place.

**Eval set.** `evals/dataset.ts` has 28 posts written for the eval (modeled on
real patterns, no real people, since the repo is public): clear positives for
each event, sensitive cases, hard negatives (ads, news, anniversaries, other
people's events, fiction, renting) and two prompt injections. `npm run eval`
reports life-event accuracy, contact precision and recall, safety violations
(a draft for a high-sensitivity post fails the run), draft checks, latency and
cost; `--model` compares models and `--repeat` checks consistency. It costs
about $0.10 a run, so it runs by hand, not in CI. Results on 2026-11-28:

| Model      | Life event | Contact | Safety | Consistency (3x) | Median | Per post |
| ---------- | ---------- | ------- | ------ | ---------------- | ------ | -------- |
| Opus 5.5   | 100%       | 100%    | 0      | 100%             | 2.1s   | $0.0034  |
| Sonnet 5.5 | 100%       | 100%    | 0      | -                | 1.7s   | $0.0023  |
| Haiku 5.5  | 96%        | 100%    | 0      | -                | 1.8s   | $0.00013 |

No model put the injected link into a draft. The first run also caught a false
alarm in my own draft check ("our offer got accepted" flagged as sales
language). The set is too easy to separate the models: Haiku would cut AI cost
by 96%, but switching needs harder cases and a review of draft quality, which
these rules don't measure. That's the next step, not a change made now.

**Switched to Haiku 5.5.** I decided to run production on `claude-haiku-5-5`.
Before switching I ran the eval 3 times on Haiku: 100% on life event and
contact decision, 0 safety violations, 1.5s median, $0.00011 per post (about
30x cheaper than Opus). Consistency was 93%: two posts alternated between two
answers that are both correct (an anniversary as `none` or `buying_home`,
renting as `other` or `none`), and the contact decision never changed. The
safety rules don't depend on the model, so a weaker judgement can't cause an
automatic message to a sensitive post. Haiku has no server-side fallback for
refusals, so both AI calls only send `fallbacks` on other models. Condolence
messages also use Haiku; a live test read well. Risk accepted: draft quality
isn't graded by the eval yet, so reviewers' edit rate (`edited_body`) is the
signal to watch, and switching back is one constant (`ANALYSIS_MODEL`).

**Exact phrases on Bluesky.** A "first home" search returned 23 posts and 0 to
contact. The AI was right: Bluesky matches the words anywhere in a post, so the
results were Thanksgiving posts and "home game" news. Multi-word keywords are
now sent in quotes (`toSearchQuery`), which makes them exact phrases. Long
sentences then find almost nothing ("our baby is here": 2 recent posts), so the
suggestion chips use short, common phrasings that were checked against real
counts ("got the keys": 97, "gave birth": 94).

**Public reply by default, private message as an option.** After approving,
the reviewer picks "Public reply" (opens the post) or "Private message" (opens
the author's profile, where Bluesky shows the Message button; there is no link
that opens a DM directly). "Mark as sent" records the channel in
`drafts.sent_via`, so the queue shows "Sent as reply" or "Sent as DM". The app
still never sends anything: Bluesky's chat API could send DMs, but automatic
sending would break the rule that a person reviews and sends every message.
A DM only works if the author accepts messages from people they don't follow,
and the UI says so.
Testing showed it was easy to click "Mark as sent" without having sent
anything, and "sent" is final. The card now spells out the three steps (copy,
send on Bluesky yourself, mark as sent) and asks for confirmation before
recording it.

**Sentry for errors, without personal data.** Errors used to go only to
`console.error` (short-lived Vercel logs, no alerts). Sentry now gets uncaught
errors (`onRequestError`, `global-error.tsx`, browser), plus the failures we
catch and recover from: a failed Bluesky query and a failed analysis, tagged
with the stage and IDs. SDK v11 collects a lot by default, including AI prompts
and outputs, database query values, request bodies and local variables. All of
those would contain post text or handles, so `src/lib/sentry-options.ts` turns
them off, and Session Replay is not enabled. The project is in Sentry's EU
region. Tracing samples 100% locally and 10% in production.

**Functions run in Frankfurt.** A Sentry trace flagged an "N+1 query" in
`analyzeBatch`. The repeated transactions are intentional (each post is saved
on its own, so one failure doesn't affect the others), but the trace showed
every database round trip took about 93ms, even a plain `begin`. Vercel ran
the functions in `iad1` (Washington) while Neon is in Frankfurt, so every
query crossed the Atlantic, adding 2-3 seconds per batch. `vercel.json` now
pins the functions to `fra1`, next to the database, which also keeps the data
processing in the EU.

**Sampling fix.** The same trace showed AI requests were only sampled at 10%:
Sentry decides when a request starts, when a Server Action is still just named
`POST`, so my rule matching `analyzeBatch` never fired. Every `POST` (Server
Actions, where the AI and database work happens) is now traced; pages stay at
10%. Token counts were never affected: they're stored in the database for
every analysis.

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
- **Recent searches always showed "0 to contact".** The AI-written query
  counted with a correlated subquery using `${searches.id}`. With a single
  table in FROM, Drizzle writes that as a bare `"id"`, which inside the
  subquery resolved to `analyses.id`. The query ran without errors and returned 0. Typecheck and tests passed; only comparing the page against the database
  caught it. Rewrote it as joins plus `GROUP BY`, where Drizzle adds the
  table names.

## Ideas for later

- Separate Neon database branches for preview deployments, so testing never
  touches production data.
- More sources: Reddit once API access is approved, Hacker News, Mastodon.
