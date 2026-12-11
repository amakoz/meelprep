# MeelPrep — agent guide

Daily meal planner (HITL): fill slots → generate names → review → shopping list. **Next.js is a thin UI.** **Supabase is the source of truth.** **n8n** (or the local mock) owns generation logic.

Read this file first. Deep dives live in [`docs/ai/`](docs/ai/README.md). Human-facing overview: [`README.md`](README.md). Living product plan: [`docs/plan.md`](docs/plan.md).

**Agent journal:** [`docs/journal/`](docs/journal/README.md) holds the current state, baselines, codebase map, n8n spec, refactor/feature backlogs, **decisions** and open questions. Follow its read order before starting a task and add a log entry when you finish.

## Git workflow (owner rule: `main` is owner-only)

1. `git switch develop && git pull`, then `git switch -c <type>/<ID>-<slug>` (e.g. `refactor/R-01-planner-lint`, `n8n/N-03-front-door`, `feat/F-05-job-errors`). **One backlog item per branch.**
2. Small conventional commits (`feat(scope): …`, `fix`, `refactor`, `chore`, `docs`).
3. `gh pr create --base develop` and fill in the PR template (backlog id, verification, docs, journal log).
4. You may merge your own PR into `develop` once CI (`newman`) is green. **Never** push to `main`, open or merge PRs into `main`, use `gh pr merge --admin`, or change branch protection. `develop → main` is the owner's job.

Details and reasons: [`docs/journal/decisions.md`](docs/journal/decisions.md) (D-01…D-07).

---

## Quick start

```bash
pnpm install
cp .env.example .env.local   # fill Supabase + N8N_WEBHOOK_URL
pnpm dev
```

- Package manager: **pnpm** only (not npm).
- Default dev URL is often **3001** if 3000 is taken.
- Database: **cloud Supabase holds test data** (no production yet). Agents push **merged** migrations to it themselves (D-12: `--dry-run` first, verify after). Agents develop against the local stack: `pnpm db:start` (ports 554xx) applies `supabase/migrations/*` in order; `pnpm db:reset` re-applies; `pnpm db:types` regenerates `database.types.ts`. Point `.env.local` at the local API URL/keys from `pnpm db:status` when testing schema changes.
- n8n: `pnpm n8n:up` (stack in `n8n/stack/`), then `pnpm n8n status`. See [`n8n/README.md`](n8n/README.md).
- Without Supabase env, `src/data/repo.ts` falls back to an in-memory store (UI still works).

| Env | Role |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser/SSR key (`ANON_KEY` fallback OK) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only writes past RLS (optional but helps mock/n8n) |
| `N8N_WEBHOOK_URL` | Mock (`…/api/mock-n8n`) or live n8n webhook |
| `N8N_WEBHOOK_SECRET` | Shared secret sent as `x-webhook-secret`. Must equal `MEELPREP_WEBHOOK_SECRET` in `n8n/stack/.env` |
| `DEMO_USER_ID` | Must match seeded profile in `0001_init.sql` |
| `JOB_STALE_MS` | Optional. A job with no update for this long is failed and the menu recovered (default 120000) |
| `MOCK_N8N_DELAY_MS` / `MOCK_N8N_FAIL` | Optional, mock only: add a delay / force a job error (testing R-05 paths) |
| `N8N_API_URL` / `N8N_API_KEY` | Agent tooling only (`pnpm n8n`, n8n-mcp) |

---

## Architecture (non‑negotiables)

1. **Thin UI** — Server Actions in `src/app/actions/` persist to Postgres and POST one webhook. No OpenAI calls in React or Route Handlers except the mock processor.
2. **Supabase = truth** — Menus, meals, jobs, shopping lists. UI reads a `PlannerDTO` from `src/data/dal.ts` → `src/data/repo.ts`.
3. **Two-phase AI** — `generate_menu` / `regenerate_meals` fill **names only**. `generate_shopping` runs **after approve** (or skip-to-shop when the board is already full).
4. **Generate never overwrites filled slots** — Only `source=empty` cells go to n8n.
5. **Dirty names** — If `display_name` ≠ `recipes.name`, do not reuse old `recipe_ingredients` for shopping.
6. **Contracts are typed** — `src/lib/n8n/contracts.ts` is the single webhook shape. Mock and live n8n must write the **same columns**.

```mermaid
flowchart LR
  UI[Next.js UI] --> DAL[dal.ts]
  DAL --> Repo[repo.ts]
  DAL --> N8N[n8n or mock]
  Repo --> SB[(Supabase)]
  N8N --> SB
```

---

## Repository map

| Path | Purpose |
| --- | --- |
| `src/app/page.tsx` | RSC home; `?menu=` selects a menu |
| `src/app/actions/menu.ts` | Settings, generate, regenerate, approve, favorites, **New menu** (redirect) |
| `src/app/actions/shopping.ts` | Manual shopping items |
| `src/app/api/mock-n8n/route.ts` | Local webhook stand-in |
| `src/proxy.ts` | Next.js 16 session refresh (not `middleware.ts`) |
| `src/components/planner/` | Board, AI panel, history select, review, shopping |
| `src/data/dal.ts` | Job orchestration, `emitN8nJob`, error recovery |
| `src/data/repo.ts` | All Supabase reads/writes; in-memory fallback |
| `src/lib/n8n/` | `contracts`, `client`, `handlers`, `catalog` |
| `src/lib/supabase/` | Typed clients, `database.types.ts`, env helpers |
| `supabase/` | Supabase CLI project: `config.jsonc` (local ports 554xx), `migrations/` (schema, RLS, data fixes), `seed.sql` (local-only fixtures) |
| `n8n/` | `stack/` (docker compose), `workflows/` (MeelPrep workflow JSON = source of truth), `credentials.manifest.json`, `scripts/` |
| `postman/` | OpenAPI webhook contract + Newman suites |
| `docs/journal/` | Agent journal: state, backlogs, decisions, logs |

Key UX (current):

- **History** — compact `<select>` above AI panel (`HistoryPanel.tsx`).
- **Skip generation** — when every slot is filled on a draft, AI panel shows **Build shopping list** (`isBoardFilled` in `menu-utils.ts`).
- **Shopping labels** — `shopping_list_items.used_for text[]`; UI shows meal names under each ingredient; repo rehydrates from recipes when n8n omits the column.

---

## Menu status flow

| Status | UI |
| --- | --- |
| `draft` | Plus slots + AI panel; may skip to shop if full |
| `generating` | Disabled controls; poll + Realtime; recover only on job `error` / stale (`JOB_STALE_MS`, default 2 min) |
| `review` | Rename, select, regenerate, approve |
| `approved` / `shopping` | Planning locked; shopping panel; history + New menu |

**New menu:** archive current (unless already blank draft), create draft, **`redirect(/?menu=<id>)`** — do not only `revalidatePath("/")` or the old menu reloads.

---

## n8n / mock

- Client: `src/lib/n8n/client.ts` — if URL contains `/api/mock-n8n`, runs `processN8nJob` in-process via `after()`.
- Live n8n: POST JSON with `action` ∈ `generate_menu` | `regenerate_meals` | `generate_shopping`.
- Header: `x-webhook-secret` when `N8N_WEBHOOK_SECRET` is set.
- **PostgREST filters in n8n:** separate `eq` conditions per field — not SQL strings like `uuid and slot=dinner`.
- **Prompts:** JSON-only; stringify objects; never send full ingredient lists to the LLM on `generate_menu`.
- **Shopping writes:** set `used_for` to meal display names (Postgres `text[]`), e.g. `["Greek salad","Roast chicken"]`.

Details: [`docs/ai/n8n.md`](docs/ai/n8n.md).

**Workflows are code:** n8n workflow JSON lives in [`n8n/workflows/`](n8n/README.md) and is synced with `pnpm n8n pull|push|status|executions`. Always `pull` before editing, never hardcode keys in nodes (`pnpm n8n check`), and keep mock parity with the write matrix in [`docs/journal/02-n8n-layer.md`](docs/journal/02-n8n-layer.md). The Docker stack is `n8n/stack/` (`pnpm n8n:up|down|logs`). Never read or commit its `.env`. Only workflows named `MeelPrep …` (or tagged `meelprep`) are versioned. Agents also have **n8n-mcp** (node schemas + validation) and a **read-only Supabase MCP** for the cloud project, if they're registered on the machine (see `n8n/README.md`).
- **Recipe quantities are per portion** (D-02). Multiply by `menus.portions` only when aggregating shopping lists.

---

## Supabase

- Demo user via `current_app_user_id()` when no Auth UI.
- Favorites need `0002_recipes_write.sql` (insert name-only recipes).
- Realtime on `menus`, `menu_meals`, `shopping_lists` for active `menu_id`.
- `service_role` must never be imported in client components.

Details: [`docs/ai/supabase.md`](docs/ai/supabase.md).

---

## Verify after changes

```bash
pnpm lint        # must be clean (since R-01)
pnpm typecheck
pnpm build
pnpm db:reset && pnpm db:types   # if you touched supabase/migrations (types must not drift)
pnpm postman:test # with the app running locally
pnpm n8n check    # if you touched n8n/workflows
pnpm test:n8n     # n8n Code node unit tests (CI runs both)
```

Manual smoke (with Supabase + dev server):

1. Empty draft → fill slot manually → **Build shopping list** appears when all slots filled.
2. Partial board → **Generate empty slots** only fills empties.
3. Review → approve → shopping list with `(meal names)` under ingredients when recipes linked.
4. **New menu** → URL changes to new `?menu=` and history select matches.
5. History select switches menus without stale board.

Agent smoke notes (learned the hard way, see `docs/journal/log/2026-12-11-N-11-n8n-status.md`):

- Next 16 allows **one `next dev` per folder**. If the owner's dev server is running, don't stop it: smoke a production build (`pnpm build && pnpm exec next start -p 3100`) or use a git worktree. Override env in the shell (local Supabase from `pnpm db:status`, `N8N_WEBHOOK_URL=http://localhost:3100/api/mock-n8n`). Process env wins over `.env.local`, so you never need to read it. `NEXT_PUBLIC_*` must also be set for `build`.
- Next renders its own route announcer with `role="alert"`. Select app alerts with `[role=alert]:not(#__next-route-announcer__)`.
- Right after `gh pr create`, `gh pr checks` can report "no checks". Wait until the check is listed, then `--watch`.
- To see whether a pushed n8n draft is live, run `pnpm n8n status` (published vs draft). Don't fetch the n8n API by hand: that needs the key from `.env.local`.

---

## Do not

- Replace `src/app/page.tsx` with unrelated templates.
- Commit `.env.local`, `n8n/stack/.env`, service role keys, or agent/editor tool config (`.claude/`, `.mcp.json`, `.cursor/settings.json`).
- Read or print `.env*` files. Refer to variables by name.
- Push migrations to the cloud from an unmerged branch, skip the `--dry-run`, or run `migration repair` / `db reset` against the cloud (D-12). Write to cloud tables outside the app/n8n flows. Develop against the local stack.
- Delete Docker volumes (`down -v`, `docker volume rm`). `n8n_n8n-data` holds the n8n encryption key.
- Edit a migration that's already merged. Add a new one (`pnpm db:migration <name>`).
- Use `npm install` / `npm` scripts.
- Put business logic or LLM calls in client components.
- Overwrite filled `menu_meals` on generate.
- Skip updating **README.md** and **docs/plan.md** when behavior, schema, or env changes (see `.cursor/rules/docs-sync.mdc`).

---

## Documentation duty

When you ship a user-visible or architectural change, update in the **same PR / session**:

1. [`README.md`](README.md) — status, setup, features reviewers care about.
2. [`docs/plan.md`](docs/plan.md) — as-built scope, todos, risks.
3. [`docs/ai/`](docs/ai/README.md) — if n8n contracts, schema, or flows changed.

---

## Next.js note

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
