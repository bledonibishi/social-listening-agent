# Social Listening Outreach Agent

Finds people publicly talking about life events that suggest they may need life
insurance (a new baby, buying a house, losing a parent, starting a business),
collects what they said, and suggests a thoughtful message for each person.

**Nothing is sent automatically.** A person reviews every suggested message and
sends it themselves on the platform.

- Live app: https://social-listening-agent-bipa3.vercel.app

## How it works

1. **Input:** a user enters keywords or hashtags.
2. **Find:** each keyword is searched on the selected platforms through their
   official APIs. Posts are normalized to one shape and de-duplicated.
3. **Suggest:** Claude reads each post, classifies the life event, scores
   relevance and sensitivity, and drafts a reply.
4. **Review:** a person approves, edits or rejects each draft, opens the original
   post, and marks the message as sent once they have sent it themselves.

## Stack

| Layer      | Choice                               |
| ---------- | ------------------------------------ |
| App        | Next.js 16 (App Router) + TypeScript |
| UI         | Tailwind CSS + shadcn/ui             |
| Database   | PostgreSQL on Neon, Drizzle ORM      |
| Validation | Zod                                  |
| AI         | Claude API (Anthropic SDK)           |
| Sources    | Bluesky (AT Protocol official API)   |
| Tests      | Vitest                               |
| Hosting    | Vercel, CI on GitHub Actions         |

## Project structure

```
src/
  app/                 pages and route handlers (UI layer)
  components/ui/       shadcn/ui components
  components/         app components (search form, draft editor, ...)
  lib/                code shared by browser and server (draft rules, labels)
  proxy.ts            password gate
  server/              server-only code, never sent to the browser
    actions/           Server Actions: the only entry points the browser calls
    services/          business logic (search, batch analysis, draft workflow)
    repositories/      all database queries
    ai/                Claude prompt, output schema, analysis call
    sources/           one adapter per platform + shared interface
    db/                schema, connection pool, Drizzle client
    access/            password check helpers
tests/                 unit tests
scripts/               developer scripts
drizzle/               SQL migrations
```

## Getting started

Requirements: Node 22, a Neon database, an Anthropic API key and a Bluesky App
Password.

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run db:migrate           # create the tables
npm run dev                  # http://localhost:3000
```

## Scripts

| Command                                      | What it does                           |
| -------------------------------------------- | -------------------------------------- |
| `npm run dev`                                | Start the dev server                   |
| `npm run build`                              | Production build                       |
| `npm run lint` / `typecheck`                 | ESLint / TypeScript checks             |
| `npm test`                                   | Run unit tests                         |
| `npm run format`                             | Format with Prettier                   |
| `npm run db:generate`                        | Create a migration from schema changes |
| `npm run db:migrate`                         | Apply migrations                       |
| `npm run db:studio`                          | Browse the database                    |
| `npm run try:source -- bluesky "new baby" 5` | Search a platform from the terminal    |
