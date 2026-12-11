# Supabase

## Environments

| | Cloud (production) | Local (agents / dev) |
| --- | --- | --- |
| What | Project **MeelPrep**, ref `afjhnfulkjbfjltsptul` | Supabase CLI stack from `supabase/config.jsonc` (ports **554xx**) |
| Start | always on | `pnpm db:start` / `pnpm db:stop` / `pnpm db:status` |
| Migrations | agent or owner, **after the PR is merged** (D-12): `pnpm exec supabase db push --remote --dry-run`, then without `--dry-run`, then `pnpm db:remote:list` | `pnpm db:reset` re-applies all migrations + `seed.sql` |
| Agent access | read-only Supabase MCP (scoped to the project) | full (CLI, psql via `docker exec supabase_db_meelprep psql -U postgres`) |

One-time cloud link (owner): `pnpm exec supabase login && pnpm exec supabase link --project-ref afjhnfulkjbfjltsptul`. Migrations 0001–0003 were applied by hand before the CLI existed, so record them once with `pnpm exec supabase migration repair --remote --status applied 0001 0002 0003` before the first `db push --remote`.

> **CLI 3 gotcha:** `db push`, `migration repair`, `migration list` and `gen types` target the **local** stack by default. Without `--remote` they silently change the local database, not the cloud one. Check the cloud history with `pnpm db:remote:list` (read-only).

Writing a migration: `pnpm db:migration <name>` (timestamped file, avoids clashes between parallel branches) → `pnpm db:reset` → `pnpm db:types` → commit both. Never edit a merged migration.

## Migrations (in order)

| File | Purpose |
| --- | --- |
| [`0001_init.sql`](../../supabase/migrations/0001_init.sql) | Enums, tables, RLS, diet tags seed, demo profile, pgvector, Realtime publication |
| [`0002_recipes_write.sql`](../../supabase/migrations/0002_recipes_write.sql) | Allow demo user to insert/update name-only recipes (favorites before ingredients) |
| [`0003_shopping_used_for.sql`](../../supabase/migrations/0003_shopping_used_for.sql) | `shopping_list_items.used_for text[]` for meal labels on ingredients |
| [`0004_per_portion_quantities.sql`](../../supabase/migrations/0004_per_portion_quantities.sql) | `recipe_ingredients.quantity` documented as **per portion**; rescales whole-pot seed/catalog rows (D-02) |
| [`20261210134710_n06_shopping_rpcs.sql`](../../supabase/migrations/20261210134710_n06_shopping_rpcs.sql) | n8n shopping RPCs (service role only): `mp_shopping_plan` (cache hits vs misses), `mp_write_shopping_list` (one transaction: recipes, ingredients, links, aggregated list, manual items renumbered, statuses, late-write guard). Rules: [`n8n.md`](n8n.md) → `generate_shopping` |

[`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts) is **generated** (`pnpm db:types` against the local stack). Don't edit it by hand.

## Demo user

- Seeded profile id: `00000000-0000-4000-8000-000000000001` (override via `DEMO_USER_ID`).
- `current_app_user_id()` returns `auth.uid()` or falls back to demo id — no login UI yet.
- All user-owned tables use RLS policies on `current_app_user_id()`.

## Clients

| Helper | File | Use |
| --- | --- | --- |
| `createServerSupabase()` | `server.ts` | RSC / Server Actions with cookies |
| `createBrowserSupabase()` | `client.ts` | Client Realtime subscriptions |
| `createWriteSupabase()` | `server.ts` | Writes: service role if set, else publishable key |
| `createAdminSupabase()` | `server.ts` | Service role only |

Session refresh: [`src/proxy.ts`](../../src/proxy.ts) (Next.js 16 proxy, not middleware).

## Core tables (mental model)

- **menus** — one prep batch; `meals_per_slot` jsonb; `status` drives UI; `instructions` = the user's wishes for `generate_menu` (F-15, `''` = none, check ≤ 300 chars); `variety_level` smallint 0–4 (F-16, default 2, check `menus_variety_level_range`), copied into new drafts from the latest menu.
- **menu_meals** — grid cells; `display_name` is canonical for UI and shopping.
- **recipes** + **recipe_ingredients** + **ingredients** — shared cache for shopping merge.
- **shopping_lists** / **shopping_list_items** — output; `is_manual` for extras; `used_for` for meal attribution.
- **generation_jobs** — audit trail for webhook runs.

## Realtime

Publication includes `menus`, `menu_meals`, `shopping_lists`, `shopping_list_items`, `generation_jobs`.

`PlannerApp` subscribes to changes for the active `menu_id` and calls `getPlannerSnapshot` to refresh.

## Common failures

| Symptom | Likely cause |
| --- | --- |
| Heart / favorite fails RLS on `recipes` | Run `0002_recipes_write.sql` |
| Shopping items missing meal labels | Run `0003`; n8n must set `used_for` or link `ingredient_id` + recipes |
| Writes silently fail | Missing service role for server paths that bypass RLS |
| UI stuck on generating | Check the latest `generation_jobs` row: `error` recovers at the next poll, `queued`/`running` recovers after `JOB_STALE_MS` without updates |

## In-memory fallback

If Supabase env is unset, `repo.ts` uses `src/data/memory-store.ts` with the same DTO shape. Useful for UI-only work; do not treat it as production behavior.
