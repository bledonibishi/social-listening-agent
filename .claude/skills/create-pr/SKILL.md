---
description: Create a GitHub pull request from the current branch into dev — lint, format, typecheck, tests and build must pass first.
---

Use the Agent tool with `subagent_type: "create-pr"` to create a pull request from the current branch into `dev`.

That agent (`.claude/agents/create-pr.md`) enforces these prerequisites before it will open the PR — it will stop and report a failure rather than create the PR if any fails:

- **Lint** passes (`npm run lint`)
- **Format** check passes (`npm run format:check`)
- **Typecheck** passes (`npm run typecheck`)
- **Tests** pass (`npm test`)
- **Build** passes (`npm run build`)

Report back the PR URL it returns, or the failure it reports.
