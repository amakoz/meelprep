# Project state — snapshot

_Last updated: 2026-12-11 (N-06 live, F-05, F-15, F-11, F-16). Update this file whenever a baseline changes._

## Layout (D-03)

Single repo `~/Documents/MeelPrep/meelprep` (github.com/amakoz/meelprep, **public**). The old sibling folder `~/Documents/MeelPrep/n8n/` is retired once its `.env` has moved to `n8n/stack/.env`.

```
src/            Next.js 16 app        supabase/   CLI project + migrations 0001–0004, 20261210134710 (N-06), 20261211110736 (F-15), 20261211151846 (F-16)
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
| Data (prod) | Supabase cloud **MeelPrep** `afjhnfulkjbfjltsptul` | Linked to the CLI. History 0001–0004 recorded (0001–0003 by `migration repair`, 0004 pushed), verified via the Supabase MCP on 2026-12-10. New migrations: owner runs `pnpm exec supabase db push --remote` after merge |
| Data (dev) | Supabase CLI **3.6.0** (devDep), `supabase/config.jsonc`, local ports **554xx** | `pnpm db:start / db:reset / db:types` |
| Orchestration | n8n **2.36.7** (`n8n/stack/compose.yml`, project `n8n`, volume `n8n_n8n-data`) + task runners, sandbox, searxng | `pnpm n8n:up / down / logs`. UI + API on :5678 |
| LLM (in n8n) | Google Gemini (`gemini-3-flash-preview` for names + products; products moved off `gemini-3.1-flash-lite` in N-04, which kept answering 503), Polish output | Settled: D-08 |
| Tooling | pnpm 9.12.3, Node 26 locally / 20 in CI, newman 6 | `pnpm` only |
| CI | `.github/workflows/postman.yml` (check name `newman`): lint → typecheck (`next typegen` + tsc) → `n8n check` → `test:n8n` → build → start (no Supabase) → Newman | Since R-03. No DB/type-drift check yet (R-20) |

## Agent access (per machine, not versioned: D-05)

| Tool | How | Scope |
| --- | --- | --- |
| n8n public API | `pnpm n8n …`, `N8N_API_URL` / `N8N_API_KEY` in `.env.local` | Read/write workflows, executions |
| n8n-mcp 2.106.0 | `claude mcp add --scope local n8n-mcp -- node <repo>/n8n/scripts/mcp.mjs` | Node docs/validation + workflow mgmt, telemetry off |
| Supabase MCP (official) | `claude mcp add --scope local --transport http supabase "https://mcp.supabase.com/mcp?project_ref=afjhnfulkjbfjltsptul&read_only=true"` | **Read-only** cloud inspection. Needs `/mcp` OAuth once |
| Local Supabase | `pnpm db:start` | Full read/write for migrations and tests |
| Guardrails | `.claude/settings.local.json` deny rules | No push to main, no `gh pr merge --admin`, no protection edits, no cloud `migration repair` / `db reset`; cloud `db push` of merged migrations allowed since D-12, no Docker volume deletion |

## Baselines (2026-12-10)

| Check | Result |
| --- | --- |
| `pnpm typecheck` | ✅ |
| `pnpm lint` | ✅ clean (R-01, 2026-12-10) |
| `pnpm build` | ✅ |
| `pnpm n8n check` | ✅ no hardcoded secrets |
| `pnpm n8n status` | ✅ API reachable, 8 remote workflows, 2 versioned, both published = draft (2026-12-11) |
| Local `pnpm db:start` (0001–0004 + seed) | ✅ applied cleanly. 0004 verified (lentil stew → 80 g / 250 ml per portion; column comment set) |
| `pnpm db:types` | ✅ generated file adopted (replaced the hand-written one); typecheck ✅ after typing `createJob.request` as `N8nPayload` |
| Unit tests | none for the app (R-13). `pnpm test:n8n`: 13 tests (Code nodes + `scripts/variety-report.mjs`) ✅ 2026-12-11 |
| Variety (`pnpm variety:report`, cloud, 10 menus, generated only) | FAIL before F-11: breakfast jajecznica 67 %, supper sałatka 45 %, dinner kotlet schabowy 36 %, 1 exact repeat ≤ 7 days, 84 % unique names. Target: every slot ≤ 30 %, 0 repeats. **After F-11 (live, 10 menus in a row, real Gemini): PASS**, top family 10 % in every slot, 100 % unique names ([log](log/2026-12-11-F-11-live.md)) |

## Live n8n workflow health

N-03…N-06 are live. N-06: cloud migration `20261210134710_n06_shopping_rpcs` verified via the Supabase MCP and `MeelPrep - Process job` published on 2026-12-11 (`pnpm n8n activate`, then `pull` → no diff). `pnpm n8n status` (N-11) confirms published = draft for both workflows, and draft = git. **Exercised end to end on 2026-12-11** through the app (dev server :3001 → live n8n → cloud): menu `383337e1…` generate (exec 308/309) → approve → shopping (exec 310/311) in ~25 s. Both jobs `done`, 3 meals linked to recipes, 18 items, 0 duplicates, all with `used_for`, unique `sort_order`, quantities × 4 portions. See `02-n8n-layer.md`.

**F-16 live 2026-12-11:** migration pushed by an agent (D-12), both workflows published (`published = draft`, `pull` → no diff). Classic vs Wild clearly different with real Gemini (3 + 1 menus, then the Gemini quota ran out). See [log](log/2026-12-11-F-16-live.md).

**F-11 live 2026-12-11:** both workflows pushed and published (`published = draft`, `pull` → no diff). 10 menus generated in a row on the cloud pass `pnpm variety:report`. See [log](log/2026-12-11-F-11-live.md).

**F-15 live 2026-12-11:** both workflows pushed and published (`published = draft`, `pull` → no diff). Verified with real Gemini on the cloud (exec 313/315/317): the wishes are followed, diet tags win over a conflicting wish, and a prompt-injection wish is ignored. See [log](log/2026-12-11-F-15-e2e.md).

## Owner to-do (outside agent permissions)

1. **n8n webhook secret (N-03):** add `MEELPREP_WEBHOOK_SECRET=<same value as N8N_WEBHOOK_SECRET in .env.local>` to `n8n/stack/.env`, then `pnpm n8n:up`. Until then the container runs with the test value an agent set (`dev-webhook-secret`), and any other app secret gets 401.
2. ~~After merging a PR that adds a migration: push it.~~ Since D-12 (2026-12-11) an agent does this after merge (permissions changed by the owner the same day).
   - ~~**Pending: F-16**~~ ✅ `20261211151846_f16_variety_level` pushed by an agent on 2026-12-11 (D-12, first use; verified with `db:remote:list` + Supabase MCP).
   - ~~**Pending: F-15**~~ ✅ `20261211110736_f15_menu_instructions` pushed by the owner on 2026-12-11 (verified via the Supabase MCP).
3. ~~**N-06 rollout**~~ ✅ done 2026-12-11 (migration on cloud, workflow published). Kept for reference. **(order matters):** after the N-06 PR is merged, (a) `pnpm exec supabase db push --remote` (adds `mp_shopping_plan` / `mp_write_shopping_list`), (b) `pnpm n8n push n8n/workflows/meelprep-process-job.json` (or ask an agent), (c) `pnpm n8n pull` → no diff. Publishing the workflow before (a) makes every shopping job fail with a PostgREST 404 (the app then restores the menu, nothing is lost).

Done 2026-12-10: n8n `.env` moved to `n8n/stack/` (stack runs from the repo, same volume); Supabase MCP authenticated; cloud linked, 0001–0003 repaired and 0004 pushed (verified: history 0001–0004, lentil stew 80 g / 250 ml, column comment set); `.env.example` committed.

## Secrets and env (names only)

App `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `DEMO_USER_ID`, `NEXT_PUBLIC_APP_URL` (optional), `N8N_API_URL`, `N8N_API_KEY`.
n8n stack `n8n/stack/.env`: names in `n8n/stack/env.example`. **Agents never read or commit either file.**
