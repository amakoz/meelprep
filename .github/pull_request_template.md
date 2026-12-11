<!-- PRs from agents target `develop`. Only the owner merges into `main`. -->

## Backlog item

<!-- e.g. R-01 / F-05 / N-03 — link the journal entry -->

## What changed

## Verification

- [ ] `pnpm typecheck`
- [ ] `pnpm lint` (no new errors vs. baseline in `docs/journal/00-project-state.md`)
- [ ] `pnpm build`
- [ ] `pnpm postman:test` (app running) — if contracts/mock/webhook touched
- [ ] `pnpm db:reset && pnpm db:types` with no type drift — if migrations touched
- [ ] `pnpm n8n pull && pnpm n8n check` (file = instance, no secrets) — if n8n workflows touched
- [ ] Manual smoke steps from `AGENTS.md` — if UI/flow touched

## Docs & journal

- [ ] README / `docs/plan.md` / `docs/ai/*` updated where behavior, schema, env or contracts changed
- [ ] Journal: log entry added, backlog item ticked, `00-project-state.md` baselines updated if changed
- [ ] New migration? After merge: `pnpm exec supabase db push --remote --dry-run`, then push, then `pnpm db:remote:list` (D-12, say so here)
