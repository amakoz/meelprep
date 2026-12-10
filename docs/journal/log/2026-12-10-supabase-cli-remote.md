# Fix: Supabase CLI 3 commands need `--remote` for the cloud

- Date: 2026-12-10
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `fix/R-07-supabase-cli-remote` → `develop`
- Items: R-07 follow-up, R-17 follow-up (`.env.example`)

## Goal

The owner ran the documented cloud steps (`migration repair`, `db push`), but the cloud project was unchanged.

## Findings (verified)

- Supabase MCP (read-only, cloud): `list_migrations` → `[]`, `supabase_migrations.schema_migrations` doesn't exist, `recipe_ingredients` still holds whole-pot quantities (lentil stew 180 g / 400 ml), and there's no column comment. So 0004 isn't applied in the cloud.
- `supabase migration list --help` (CLI 3.6): "Local by default. Pass --remote for the linked project." Same for push/repair. The documented commands came from CLI 2, so they ran against the local stack. `supabase/.temp/project-ref` exists, so the link itself worked.
- The `.env.example` commit (`7fac0c7`) landed on `chore/agent-foundation` after PR #1 was squash-merged, so it wasn't in `develop`. Cherry-picked here.
- n8n stack started from `n8n/stack/` with the moved `.env`. `pnpm n8n status` sees all 7 workflows, so the volume was reused.

## What changed

- Docs/journal/PR template: cloud commands use `--remote`. Added a CLI 3 gotcha note to `docs/ai/supabase.md`.
- `package.json`: removed the deprecated `--local` from `db:types`. New read-only `pnpm db:remote:list`.

## Verification

- `pnpm typecheck` (see PR). No code paths changed.

## Follow-ups

- Owner: rerun the repair + push with `--remote`, then `pnpm db:remote:list`. An agent then re-checks the cloud through the Supabase MCP.

## Update: cloud verified

The owner reran the commands with `--remote`. The Supabase MCP shows `list_migrations` → 0001–0004, `recipe_ingredients` per portion (lentil stew 80 / 250 / 0.5 / 1; tomato soup 200 / 1 / 1 / 10), and the quantity column comment set. `pnpm db:remote:list` (owner) shows Local = Remote for 0001–0004.
