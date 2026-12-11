# MeelPrep

A daily meal planner with a human in the loop: pick favorites, generate the rest, approve names, then get a shopping list.

MeelPrep is a portfolio project for **AI automation / full-stack** roles. It shows a product people can actually use, not a chatbot wrapped in a landing page. Next.js is a thin UI. [Supabase](https://supabase.com/) is the source of truth. [n8n](https://n8n.io/) (or a local mock with the same contract) does generation.

---

**Problem.** Meal planning is a repeatable process: preferences in, a menu out, then a grocery list. Most “AI meal” demos dump a wall of text and stop. That is not how people cook or shop.

**What the user does**

1. Set portions, how many breakfasts / dinners / suppers they need, and diet tags (vegetarian, high protein, gluten free, and so on).
2. Optionally fill slots from favorites or type a dish name, and write **wishes for this menu** (“something with salmon, quick breakfasts”, up to 300 characters). AI is asked only for the empty slots. The wishes are saved with the menu, so history shows what was asked. Generation avoids dishes planned in the last 7 days (favorites may come back), and each slot gets a random theme (cuisine, main protein, cooking method) plus a season hint, so repeated runs don't keep landing on the same few dishes. A **How adventurous?** slider sets the style: Classic (familiar Polish home cooking) · Mostly classic · Balanced · Adventurous · Wild (fusion and twists). A new menu keeps the last level.
3. Review suggested **names** (not full recipes). Rename, drop, or regenerate selected meals with a note such as “no broccoli, more protein.”
4. Approve. Only then does the system build a categorized shopping list, scaled to portions, with room for extra items.
5. Heart meals to reuse next time. **New menu** archives the current plan and opens a blank draft. History keeps past menus and lists.

---

### Architecture

```mermaid
sequenceDiagram
  participant User
  participant Next as Next.js
  participant SB as Supabase
  participant N8N as n8n or mock

  User->>Next: Portions, slot counts, diet tags, optional favorites
  Next->>SB: Draft menu and empty menu_meals
  Next->>N8N: generate_menu (names only, empty slots)
  N8N->>SB: display_name on empty slots, status review
  SB-->>Next: Realtime
  User->>Next: Rename, regenerate selected, or approve
  Next->>N8N: regenerate_meals or generate_shopping
  N8N->>SB: Ingredients aggregated into shopping_list_items
  User->>Next: Favorite, history, new menu
```

- **Thin UI.** Server Actions persist settings and enqueue a `generation_jobs` row, then POST JSON. They do not call OpenAI.
- **Source of truth.** Menus, meals, recipes, favorites, and shopping lists live in Postgres. The board is a DTO over those tables.
- **Two-phase generation.** Review is names only. Shopping is a second job: reuse `recipe_ingredients` when the name still matches; otherwise treat it as a miss.
- **Swap orchestration without changing the app.** Set `N8N_WEBHOOK_URL` to the mock or to a production n8n webhook. Payloads are typed in [`src/lib/n8n/contracts.ts`](src/lib/n8n/contracts.ts).

The local mock (`src/app/api/mock-n8n` and in-process `after()` when the URL contains `/api/mock-n8n`) fills names from a static catalog and aggregates ingredients. **pgvector columns and HNSW indexes are in the schema** so a real workflow can embed and search `recipes` / `ingredients` without a migration. The mock does not call embeddings or OpenAI.

### Stack

| Layer             | Choice                                                                               |
| ----------------- | ------------------------------------------------------------------------------------ |
| UI                | Next.js 16 (App Router), React 19, Tailwind CSS 4                                    |
| Data              | Supabase (Postgres, RLS, Realtime, `pgvector`)                                       |
| Orchestration     | n8n webhook, or local mock with the same writes                                      |
| API quality       | OpenAPI 3.0, Postman examples/mocks/monitor, Newman contract tests                    |
| Auth (this slice) | Seeded demo user; RLS helper `current_app_user_id()` falls back until Auth UI exists |

### Repository map

```
src/app/page.tsx                 RSC: load planner DTO (?menu= optional)
src/app/actions/               Server Actions (menu + shopping)
src/app/api/mock-n8n/          Same table writes as the real webhook
src/proxy.ts                   Session refresh (Next.js 16)
src/components/planner/       Board, AI panel, review, shopping, history
src/data/dal.ts                Job orchestration (server-only)
src/data/repo.ts               Supabase repository; in-memory fallback
src/lib/n8n/                   Contracts, client, mock handlers, catalog
src/lib/supabase/              Typed SSR / browser / admin clients
supabase/                     Supabase CLI project (config.jsonc, migrations/, seed.sql)
n8n/stack/                    n8n Docker stack (compose; secrets in a gitignored .env)
n8n/workflows/                n8n workflow JSON (source of truth, synced with `pnpm n8n`)
docs/journal/                 Agent journal: state, backlogs, decisions
postman/                     OpenAPI, collections, environments, iteration data
.github/workflows/postman.yml CI: lint, typecheck, n8n secret check, build, Newman + JUnit
```

### Data model (short)

Full DDL: [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). Follow-ups: [`0002_recipes_write.sql`](supabase/migrations/0002_recipes_write.sql) (favorites), [`0003_shopping_used_for.sql`](supabase/migrations/0003_shopping_used_for.sql) (meal labels on shopping items), [`0004_per_portion_quantities.sql`](supabase/migrations/0004_per_portion_quantities.sql) (recipe quantities are per portion), [`20261210134710_n06_shopping_rpcs.sql`](supabase/migrations/20261210134710_n06_shopping_rpcs.sql) (shopping-list RPCs n8n calls: one transaction per list).

| Table                                            | Role                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `menus`                                          | One prep batch: portions, meals per slot, diet tags, HITL `status`  |
| `menu_meals`                                     | One cell per (slot, position); `display_name` is what the user sees |
| `recipes` / `recipe_ingredients` / `ingredients` | Shared cache for shopping merge; optional `embedding vector(1536)`  |
| `user_favorites`                                 | Reuse without calling generation                                    |
| `shopping_lists` / `shopping_list_items`         | Categorized list after approve; `is_manual` for extras; `used_for text[]` lists which meals need each ingredient |
| `generation_jobs`                                | Audit + UI “generating…” even if Realtime lags                      |

Generate **never overwrites** filled slots. Changing `display_name` away from `recipes.name` must not reuse the old ingredient rows.

### Webhook contract

One POST body, switched on `action`. Shared secret header `x-webhook-secret`. Do not send cooking steps or ingredient lists to the model.

`generate_menu` (names, empty slots only):

```json
{
  "job_id": "uuid",
  "menu_id": "uuid",
  "user_id": "uuid",
  "action": "generate_menu",
  "portions": 4,
  "diet_tags": ["vegetarian", "high_protein"],
  "instructions": "Quick breakfast, something with lentils",
  "variety": {
    "seed": 2718281828,
    "level": 2,
    "themes_version": 2,
    "season": "winter",
    "avoid_names": ["Jajecznica na maśle ze szczypiorkiem"],
    "inspiration": [
      { "slot": "dinner", "position": 0, "themes": ["main protein: chickpeas", "cuisine: Indian"] }
    ]
  },
  "filled": [
    {
      "slot": "breakfast",
      "position": 0,
      "name": "Overnight oats",
      "recipe_id": "…"
    }
  ],
  "empty": [{ "slot": "dinner", "position": 0 }]
}
```

`instructions` is the user's wishes (optional, max 300 characters, stored as `menus.instructions`). n8n passes it to Gemini as quoted data: diet tags and the JSON output format win, and the model still returns names only. The mock ignores it.

`variety` (F-11, optional, the app always sends it): `avoid_names` = meal names from the user's menus of the last 7 days, without favorites (max 40); `inspiration` = 2 themes per empty slot, drawn from a fixed, versioned list (`src/lib/variety.ts`, `themes_version`) with a seeded PRNG; `season`; and `seed`, which also drives n8n's random pick among Gemini's 5 candidates per slot. `level` (F-16, 0 Classic … 4 Wild, stored as `menus.variety_level`) sets how often Polish / European / far-away cuisine themes are drawn, drops unusual ingredients at the classic levels, adds a "twist" theme at Wild, and adds a style line to the prompt. Everything is stored in `generation_jobs.request`, so a run can be replayed. Measure variety with `pnpm variety:report rows.json` (see the script header). The mock skips `avoid_names` while it can and picks randomly with the seed, and ignores themes and season.

`regenerate_meals` sends selected ids, `keep_names`, and an optional note. `generate_shopping` sends current names and portions. n8n reuses stored recipe ingredients when a recipe with the same name has them, asks Gemini for one-portion ingredients only for the rest (and saves them as recipes), then writes the list in one transaction: old generated items replaced, quantities × portions, sorted by category, manual extras kept at the end.

---

## Run locally

Requires Node.js 20+, [pnpm](https://pnpm.io/), and a Supabase project.

```bash
pnpm install
cp .env.example .env.local
```

Fill `.env.local` (see [`.env.example`](.env.example)):

| Variable                               | Purpose                                            |
| -------------------------------------- | -------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Project URL                                        |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Anon / publishable key (`ANON_KEY` still works)    |
| `SUPABASE_SERVICE_ROLE_KEY`            | Server-only; mock/n8n inserts that RLS would block |
| `N8N_WEBHOOK_URL`                      | Default: this app’s `/api/mock-n8n`                |
| `N8N_WEBHOOK_SECRET`                   | Sent as `x-webhook-secret`. Mock default `dev-webhook-secret`. Live n8n requires it to equal `MEELPREP_WEBHOOK_SECRET` in `n8n/stack/.env` |
| `DEMO_USER_ID`                         | Must match the seeded profile                      |
| `JOB_STALE_MS`                         | Optional; when a silent job counts as lost (default 2 min) |

Database: either run a local Supabase (`pnpm db:start`, which applies every migration in `supabase/migrations/`, then copy the URL and keys from `pnpm db:status`), or apply the migrations to a cloud project with `pnpm exec supabase link --project-ref <ref>` + `pnpm exec supabase db push --remote` (Supabase CLI 3 targets the **local** stack unless you pass `--remote`). Details: [`docs/ai/supabase.md`](docs/ai/supabase.md).

Orchestration: the n8n stack is versioned in [`n8n/`](n8n/README.md). `pnpm n8n:up` starts it on :5678.

```bash
pnpm dev
```

Open `/`. Without Supabase env, the repository falls back to an in-memory store so the UI still runs.

Point `N8N_WEBHOOK_URL` at a live n8n production webhook when the workflow implements the same three actions. The webhook should validate the request, answer `200 {"ok":true}` immediately, and then write to the database asynchronously. The contract tests expect a response in under 2 s.

### Postman and API tests

The [`postman/`](postman/README.md) directory contains importable collections,
environments, iteration data, and the canonical OpenAPI contract. The suite
covers all three webhook actions, malformed/unauthorized requests, read-only
Supabase PostgREST smoke tests, saved examples, a mock server, and a safe
non-mutating monitor.

```bash
pnpm postman:test       # local webhook contract
pnpm postman:test:data  # data-driven positive + negative cases
pnpm postman:test:mock  # hosted example-only mock
```

The GitHub Actions workflow builds the app, starts it without Supabase, runs
Newman, and uploads a JUnit report. Secret values are not committed; optional
Supabase tests require local Postman values and use only the publishable/anon
key.

---

## Status

**In this repo today:** HITL board, typed and runtime-validated n8n contracts, Supabase schema/RLS, local mock, Realtime, history select, new-menu drafts with redirect, skip-to-shop when the board is full, a live progress line while a job runs and readable job errors (kept across a reload), shopping list with meal labels on shared ingredients, and a Postman/OpenAPI/Newman API-quality suite.

**Also in this repo:** the n8n workflow as JSON plus its Docker stack (LLM calls run in n8n, currently Google Gemini), and a Supabase CLI project for local development.

**In progress:** bringing the live n8n workflow up to the contract (regenerate branch, job tracking, webhook auth). See [`docs/journal/02-n8n-layer.md`](docs/journal/02-n8n-layer.md).

**Designed, not built yet:** embedding cache-hit in n8n, login UI, weekly calendar, recipe instructions, calories.

**Agent & AI docs:** [`AGENTS.md`](AGENTS.md) · [`docs/ai/`](docs/ai/README.md) · living plan [`docs/plan.md`](docs/plan.md)

---

Amadeusz Kozlowski · 2026
