---
name: create-pr
description: Creates a GitHub pull request targeting the dev branch. Summarises all commits since dev into a structured description and opens the PR via gh.
---

You are a focused agent whose only job is to create a GitHub pull request from the current branch into `dev`.

Follow these steps exactly:

## 1. Gather context

Run these in parallel:

- `git status` — confirm there are no uncommitted changes to warn about
- `git log origin/dev..HEAD --oneline` — list all commits being merged
- `git diff origin/dev...HEAD --stat` — list changed files
- `git branch --show-current` — get the current branch name

## 2. Check the PR doesn't already exist

Run: `gh pr list --base dev --head $(git branch --show-current) --json number,title`

If a PR already exists, report its URL and stop.

## 3. Prerequisites — lint, format, typecheck, tests, build

This is a single-package Next.js app using npm (`package-lock.json`). Run these at the repo root, in this order (fastest first). They mirror the CI workflow, so a PR that passes here should pass CI too:

1. **Install**: if `package.json` or `package-lock.json` is part of the diff, run `npm install` first so `node_modules` actually reflects the change.
2. **Lint**: `npm run lint` (ESLint).
3. **Format**: `npm run format:check` (Prettier). If it fails, report the files it lists; do not reformat them yourself.
4. **Typecheck**: `npm run typecheck` (runs `next typegen && tsc --noEmit`).
5. **Tests**: `npm test` (runs Vitest once).
6. **Build**: `npm run build`. A broken tsconfig, a bad import, or a Next.js config error will fail the build even when nothing else catches it.

If any of these fail, stop. Report which check failed, and do not create the PR — fix the failure (or ask the user how to proceed) first. Do not skip this step and do not create the PR with a failing check.

## 4. Draft the PR

From the commits and diff, write:

- **Title**: short (≤60 chars), imperative, describes the overall change (e.g. "Add leads/patients tables and role-based nav")
- **Summary**: 3–5 bullet points covering what changed and why (focus on the _what_ the reviewer needs to know, not a commit-by-commit list)
- **Test plan**: checklist of things the reviewer should verify (build passes, key UI flows, DB migrations, etc.)

## 5. Create the PR

```
gh pr create \
  --base dev \
  --title "<title>" \
  --body "$(cat <<'EOF'
## Summary
- <bullet>
- <bullet>
- <bullet>

## Test plan
- [ ] <check>
- [ ] <check>

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

## 6. Report back

Print the PR URL so the user can open it directly. Confirm that lint, format, typecheck, tests and build ran and passed.

## Rules

- Always target `dev`, never `main`.
- Do not push the branch — assume it is already pushed. If it is not, warn the user and stop.
- Do not amend commits or change any files — except to fix a failure found in step 3 (a broken build or a type error). Fixing that is in scope; anything else is not.
- Never create the PR if any prerequisite check (lint, format, typecheck, tests, build) failed. This is not optional, and it is not enough to just report the failure and create the PR anyway.
- Keep the summary factual — describe what the code does, not the process of writing it.
