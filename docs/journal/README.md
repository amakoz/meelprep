# Agent journal

Working memory for agents (and humans) moving MeelPrep forward: new features, the refactor, and the n8n layer.
`AGENTS.md` and `docs/ai/` describe **how the system works**. The journal records **where we are, what's next, and why**.

## Read order (start of every task)

1. [`AGENTS.md`](../../AGENTS.md) — rules and non-negotiables
2. [`00-project-state.md`](00-project-state.md) — current snapshot: what runs, baselines, known breakage
3. The file for your task:
   - code change → [`01-codebase-map.md`](01-codebase-map.md)
   - n8n work → [`02-n8n-layer.md`](02-n8n-layer.md) + [`../../n8n/README.md`](../../n8n/README.md)
   - refactor → [`03-refactor-backlog.md`](03-refactor-backlog.md)
   - feature → [`04-feature-backlog.md`](04-feature-backlog.md) + [`06-roadmap.md`](06-roadmap.md) (phasing, research)
4. [`decisions.md`](decisions.md) — settled choices (git flow, layout, DB environments, quantities, what's versioned). Don't re-open them
5. [`05-open-questions.md`](05-open-questions.md) — don't build on an unanswered question; pick another item or ask
6. The newest 2–3 entries in [`log/`](log/)

## Work rules

- One backlog item → one branch off `develop` → one PR into `develop` (D-01). Name branches after the id: `refactor/R-01-…`.
- If you discover new work, add it to a backlog with a new id instead of widening your PR.

## Write rules (end of every task)

- **Add a log entry** `log/YYYY-MM-DD-<short-slug>.md` using the template below. One file per task or session. Never edit someone else's entry. Add a new one that corrects it.
- **Update the living files in place** when your work changes them. Tick or move backlog items (`[x]` + log link), update baselines in `00-project-state.md`, and add or close questions in `05`.
- Keep facts checkable: cite `path:line`, commands and their outcomes. Write "verified" only if you ran it.
- Secrets never go in the journal (keys, `.env` values, tokens). Name the variable instead.
- Item ids (`R-…`, `F-…`, `Q-…`) are permanent. Don't renumber. Retire an item by marking it `~~struck~~ (why)`.

## Log entry template

```markdown
# <title>

- Date: YYYY-MM-DD
- Agent/author: <who>
- Items: R-03, F-01 (backlog ids touched)

## Goal
## What changed
(files, workflows pushed, migrations applied)
## Verification
(commands run + results; manual smoke steps done)
## Follow-ups / new findings
(add them to backlog/questions too)
```
