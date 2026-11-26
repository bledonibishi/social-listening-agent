---
description: Create a GitHub pull request from the current branch into dev — build and typecheck must pass first.
---

Use the Agent tool with `subagent_type: "create-pr"` to create a pull request from the current branch into `dev`.

That agent (`.claude/agents/create-pr.md`) enforces these prerequisites before it will open the PR — it will stop and report a failure rather than create the PR if either fails:
- **Build** passes (`npm run build`)
- **Typecheck** passes (`npm run typecheck`)

Tests are skipped — the project has no test suite.

Report back the PR URL it returns, or the failure it reports.
