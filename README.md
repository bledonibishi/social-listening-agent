# Social Listening Outreach Agent

Finds people publicly talking about life events that often lead to an insurance
need (a new baby, buying a home, starting a business, losing a parent),
collects what they said, and suggests a thoughtful message for each person.

**Nothing is sent automatically.** A person reviews every suggested message and
sends it themselves on Bluesky.

- **Live app:** https://social-listening-agent-bipa3.vercel.app (protected by a
  shared password, sent with the submission)
- **Decision log:** [NOTES.md](NOTES.md), every decision with its reason, plus
  where AI helped and where it got things wrong

## Try it in 2 minutes

1. Open the live app and enter the password.
2. Click **Buying a home** to fill the search, then **Search Bluesky**.
3. Watch the posts being analyzed. Under **To contact**, each person has the AI's
   assessment and a suggested message; the page also shows what the AI cost.
4. Edit a message, click **Approve**, pick **Public reply** or **Private
   message**, then **Copy message** and open Bluesky to send it yourself. Back in
   the app, **Mark as sent** asks you to confirm first.
5. Search **Losing a parent**: grief posts appear under **Sensitive: your
   decision** with no message, and **Write a condolence message** drafts a
   sympathy-only note if you decide to reach out.
6. The **Review queue** tracks every message: To review, Ready to send, Sent,
   Not contacting.

## How it works

1. **Search.** Up to 5 keywords or hashtags, each searched on Bluesky through its
   official API. Multi-word keywords are exact phrases, and only posts from the
   last 60 days are fetched. Posts are de-duplicated and stored, so a post found
   again is never analyzed twice. Searches are capped at 20 per hour.
2. **Analyze.** Claude reads each post and returns structured output: the life
   event, a relevance score (0-100), a sensitivity level, its reasoning, and a
   draft reply. The browser drives the analysis in small batches so no request
   runs long, and results appear as they come in. Failed posts are retried up to
   3 times, then skipped with the reason shown.
3. **Safety rules in code.** The AI suggests; the code decides. High-sensitivity
   posts (grief, illness, financial distress) never get a message automatically,
   even if the AI says yes. They are shown in their own section so a person
   decides. For grief, a reviewer can ask for a condolence message: a separate
   prompt keeps it to sympathy, with no advice and no mention of insurance.
4. **Review.** A person edits, approves or sets aside each message, chooses a
   public reply or a private message, sends it on Bluesky themselves and marks
   it as sent. Drafts containing a link or sales language get a warning.

### What counts as a good lead

The author is a real person (not a brand, news outlet or bot), writing in the
first person about one of the four events, recently (within 60 days), with low
or medium sensitivity, in a post where a kind reply from a stranger would be
welcome. Results are ranked by relevance, which reflects how clear and how
recent the event is.

## Main decisions

| Decision                                     | Why                                                                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Bluesky first                                | Free official search API with no approval wait. Reddit and X need paid or approved access. Adding a platform is one adapter file.         |
| Next.js full stack, no separate backend      | Server Actions and server-only modules keep the API surface small. One deploy, one language.                                              |
| PostgreSQL (Neon) + Drizzle                  | Relational data (searches, posts, analyses, drafts), unique constraints for de-duplication, versioned SQL migrations checked in CI.       |
| Structured AI output, rules enforced in code | The output is validated with Zod. Safety rules (no automatic message for sensitive posts, a draft only when contacting) don't rely on it. |
| Grief: a person decides                      | All four events are covered, but a condolence message is written only when a reviewer asks for one.                                       |
| Human sends every message                    | The brief requires it. Bluesky's chat API could send DMs, but automatic sending would remove the review step.                             |
| Cost measured, cached and capped             | Token usage is stored per analysis, the system prompt is cached (about 70% cheaper per post), and searches are capped per hour.           |
| A model chosen with an eval                  | `npm run eval` measures accuracy, safety and cost on 28 written posts. Haiku matched Opus on every decision at ~1/30 of the cost.         |
| Sentry without personal data                 | Errors, timings and AI token counts only. No post text, handles, prompts, database values or user identity. EU region.                    |
| Shared password                              | Enough to keep a demo private. Real user accounts are a next step.                                                                        |

The reasoning behind each one, the eval results and the bugs testing uncovered
are in [NOTES.md](NOTES.md).

## Known limits and next steps

- **One source.** Reddit, Mastodon and X once API access allows; the adapter
  interface is ready for them.
- **Draft quality isn't graded yet.** Production runs on Claude Haiku, chosen
  with the eval (same decisions as Opus, 0 safety violations, about 30x
  cheaper). The eval checks decisions and rules, not tone; a harder set with
  graded drafts is the next step, and reviewers' edits are the signal to watch.
- **Analysis runs from the browser.** Closing the tab pauses it (it continues on
  return), and two open tabs both analyze. A server-side queue would fix both.
- **Bluesky DMs** only work if the author accepts messages from people they
  don't follow. The app opens their profile; it can't open a DM directly.
- **One shared password** instead of user accounts and roles.

## Stack

| Layer      | Choice                               |
| ---------- | ------------------------------------ |
| App        | Next.js 16 (App Router) + TypeScript |
| UI         | Tailwind CSS + shadcn/ui             |
| Database   | PostgreSQL on Neon (EU), Drizzle ORM |
| Validation | Zod                                  |
| AI         | Claude API (Anthropic SDK)           |
| Source     | Bluesky (AT Protocol official API)   |
| Monitoring | Sentry (EU region)                   |
| Tests      | Vitest, plus an eval set for the AI  |
| Hosting    | Vercel, CI on GitHub Actions         |

## Project structure

```
src/
  app/                pages (search, results, review queue, login, errors)
  components/         app components (search form, draft editor, ...)
  components/ui/      shadcn/ui components
  lib/                code shared by browser and server (draft rules, labels)
  proxy.ts            password gate
  instrumentation*.ts Sentry setup
  server/             server-only code, never sent to the browser
    actions/          Server Actions: the only entry points the browser calls
    services/         business logic (search, batch analysis, draft workflow)
    repositories/     all database queries
    ai/               prompts, output schema, analysis, condolence, cost
    sources/          one adapter per platform + shared interface
    db/               schema, connection pool, Drizzle client
    access/           password check helpers
tests/                unit tests
evals/                eval set and runner for the AI analysis
scripts/              developer scripts
drizzle/              SQL migrations
```

## Getting started

Requirements: Node 22, a Neon (or any PostgreSQL) database, an Anthropic API key
and a Bluesky App Password.

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run db:migrate           # create the tables
npm run dev                  # http://localhost:3000
```

`APP_PASSWORD` and the Sentry variables are optional locally: without them the
app is open and Sentry stays off.

**Deploying:** run `npm run db:migrate` against the production database before
deploying code that needs a new migration. Migrations here only add tables and
columns, so the running version keeps working while they are applied. CI fails
if the schema changes without a migration.

## Scripts

| Command                                      | What it does                                     |
| -------------------------------------------- | ------------------------------------------------ |
| `npm run dev`                                | Start the dev server                             |
| `npm run build`                              | Production build                                 |
| `npm run lint` / `typecheck`                 | ESLint / TypeScript checks                       |
| `npm test`                                   | Run unit tests                                   |
| `npm run eval`                               | Run the AI eval set (calls the API, about $0.10) |
| `npm run format`                             | Format with Prettier                             |
| `npm run db:generate`                        | Create a migration from schema changes           |
| `npm run db:migrate`                         | Apply migrations                                 |
| `npm run db:studio`                          | Browse the database                              |
| `npm run try:source -- bluesky "new baby" 5` | Search a platform from the terminal              |
| `npm run try:analyze -- "got the keys" 5`    | Search + analyze posts, without saving           |
| `npm run try:pipeline -- "got the keys"`     | Run search + analysis end to end                 |
