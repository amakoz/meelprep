# Project state — snapshot

_Last updated: 2026-12-10 (foundation PR). Update this file whenever a baseline changes._

## Layout (D-03)

Single repo `~/Documents/MeelPrep/meelprep` (github.com/amakoz/meelprep, **public**). The old sibling folder `~/Documents/MeelPrep/n8n/` is retired once its `.env` has moved to `n8n/stack/.env`.

```
src/            Next.js 16 app        supabase/   CLI project + migrations 0001–0004
n8n/stack/      n8n docker compose    n8n/workflows/  MeelPrep workflow JSON
postman/        API contract tests    docs/       plan, ai/, journal/
```

## Branches (D-01)

| Branch | Role | Protection |
| --- | --- | --- |
| `main` | releases, **owner only** | PR + 1 review + `newman` check, no force push/delete. Owner merges with admin bypass |
| `develop` | integration | PR + `newman` check, no force push/delete. Agents may merge green PRs |
| `<type>/<ID>-slug` | one backlog item each | — |

## Stack and versions

| Layer | What | Notes |
| --- | --- | --- |
| App | Next.js **16.3.4** (App Router, `proxy.ts`), React **19.2.8**, React Compiler, Tailwind 4 | Read `node_modules/next/dist/docs/` before using Next APIs |
| Data (prod) | Supabase cloud **MeelPrep** `afjhnfulkjbfjltsptul` | Migrations 0001–0003 were applied by hand in the SQL editor. **0004 not yet applied** (owner: see "Owner to-do") |
| Data (dev) | Supabase CLI **3.6.0** (devDep), `supabase/config.jsonc`, local ports **554xx** | `pnpm db:start / db:reset / db:types` |
| Orchestration | n8n **2.36.7** (`n8n/stack/compose.yml`, project `n8n`, volume `n8n_n8n-data`) + task runners, sandbox, searxng | `pnpm n8n:up / down / logs`. UI + API on :5678 |
| LLM (in n8n) | Google Gemini (`gemini-3-flash-preview`, `gemini-3.1-flash-lite`), Polish output | Provider decision: Q-03 |
| Tooling | pnpm 9.12.3, Node 26 locally / 20 in CI, newman 6 | `pnpm` only |
| CI | `.github/workflows/postman.yml` (check name `newman`): build → start (no Supabase) → Newman | No lint/typecheck yet (R-03) |

## Agent access (per machine, not versioned: D-05)

| Tool | How | Scope |
| --- | --- | --- |
| n8n public API | `pnpm n8n …`, `N8N_API_URL` / `N8N_API_KEY` in `.env.local` | Read/write workflows, executions |
| n8n-mcp 2.106.0 | `claude mcp add --scope local n8n-mcp -- node <repo>/n8n/scripts/mcp.mjs` | Node docs/validation + workflow mgmt, telemetry off |
| Supabase MCP (official) | `claude mcp add --scope local --transport http supabase "https://mcp.supabase.com/mcp?project_ref=afjhnfulkjbfjltsptul&read_only=true"` | **Read-only** cloud inspection. Needs `/mcp` OAuth once |
| Local Supabase | `pnpm db:start` | Full read/write for migrations and tests |
| Guardrails | `.claude/settings.local.json` deny rules | No push to main, no `gh pr merge --admin`, no protection edits, no cloud `db push`/`migration repair`, no Docker volume deletion |

## Baselines (2026-12-10)

| Check | Result |
| --- | --- |
| `pnpm typecheck` | ✅ |
| `pnpm lint` | ❌ 2 errors + 1 warning in `PlannerApp.tsx:64-71` (R-01) |
| `pnpm build` | ✅ |
| `pnpm n8n check` | ✅ no hardcoded secrets |
| `pnpm n8n status` | ✅ API reachable, 7 remote workflows, 1 versioned |
| Local `pnpm db:start` (0001–0004 + seed) | ✅ applied cleanly. 0004 verified (lentil stew → 80 g / 250 ml per portion; column comment set) |
| `pnpm db:types` | ✅ generated file adopted (replaced the hand-written one); typecheck ✅ after typing `createJob.request` as `N8nPayload` |
| Unit tests | none (R-13) |

## Live n8n workflow health

The current workflow (MeelPrep - Generate menu) has known bugs: no `regenerate_meals` branch, job status updated by `menu_id`, duplicated shopping items on re-run, unauthenticated webhook. See `02-n8n-layer.md` G-01…G-13. **Fix track: N-03…N-06.**

## Owner to-do (outside agent permissions)

1. Move the n8n secrets file into the repo stack folder (agents can't touch `.env` files), then start the stack:
   `mv ~/Documents/MeelPrep/n8n/.env ~/Documents/MeelPrep/meelprep/n8n/stack/.env && rmdir ~/Documents/MeelPrep/n8n && pnpm n8n:up`
2. Authenticate the Supabase MCP once: run `/mcp` in Claude Code → `supabase` → authenticate.
3. Link the cloud project and record the hand-applied migrations, then push 0004:
   `pnpm exec supabase login && pnpm exec supabase link --project-ref afjhnfulkjbfjltsptul`
   `pnpm exec supabase migration repair --remote --status applied 0001 0002 0003`
   `pnpm exec supabase db push --remote` (applies 0004)
   `pnpm db:remote:list` → 0001–0004 listed as applied on remote
   _(2026-12-10: first attempt ran without `--remote` and hit the local stack; cloud still had no history and old quantities, checked via the Supabase MCP.)_
4. Decide Q-03 (LLM provider, Polish output).

## Secrets and env (names only)

App `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `DEMO_USER_ID`, `NEXT_PUBLIC_APP_URL` (optional), `N8N_API_URL`, `N8N_API_KEY`.
n8n stack `n8n/stack/.env`: names in `n8n/stack/env.example`. **Agents never read or commit either file.**
