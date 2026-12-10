# Foundation: owner answers applied (layout, git flow, DB envs, n8n in repo, MCPs)

- Date: 2026-12-10
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `chore/agent-foundation` → `develop`
- Items: N-01 ✅, N-02 ✅, N-09 ✅, R-07 ✅ (cloud link pending owner), R-17 (this PR), Q-01…Q-08 resolved except Q-03

## Goal

Act on the owner's answers to Q-01…Q-08: version n8n and the project data, organize the repo, set up the agent workflow (branches, guardrails, MCP), fix the quantity semantics.

## What changed

- **Git:** created `develop` from `main` (pushed). Protection: `main` = PR + 1 review + `newman`, no force/delete; `develop` = PR + `newman`, no force/delete. Local deny rules in `.claude/settings.local.json` (not versioned): push to main, `gh pr merge --admin`, protection edits, cloud `db push`/`migration repair`, docker volume deletion.
- **n8n:** stack moved from `~/Documents/MeelPrep/n8n` to `n8n/stack/` (compose `name: n8n` pins the volume `n8n_n8n-data`), `env.example` template (names only). The stack's `.env` still has to be moved by the owner (agent access to env files is denied). Only `MeelPrep - Generate menu` is versioned; 5 experiment files dropped. `n8n.mjs`: project filter, manifest derived from workflow node refs (credential export removed from the docker script). New `pnpm n8n:up/down/logs`.
- **n8n-mcp** 2.106.0 via `n8n/scripts/mcp.mjs`, telemetry disabled, registered with local scope. Smoke test: initialize + tools/list → 29 tools.
- **Supabase:** CLI 3.6.0 devDep, `supabase init` → `config.jsonc` with ports 554xx, `seed.sql`, `pnpm db:*`. Official Supabase MCP registered locally: read-only, `project_ref=afjhnfulkjbfjltsptul` (needs OAuth via `/mcp`).
- **Q-06 / D-02:** per-portion quantities. `catalog.ts` 28 values rescaled. Migration `0004_per_portion_quantities.sql` (column comment + guarded data fix).
- **Types:** `database.types.ts` regenerated from the local schema. `repo.ts` `createJob.request` typed as `N8nPayload` (was `Record<string, unknown>`, not assignable to generated `Json`).
- **Docs:** `decisions.md` (D-01…D-07) new; `00`, `02` (current workflow + gap analysis G-01…G-13), `03`, `05` updated; `AGENTS.md` (git workflow, DB/n8n rules, do-nots), `README.md`, `docs/ai/n8n.md` (respond immediately), `docs/ai/supabase.md` (environments), `docs/plan.md`, `n8n/README.md`. `.github/pull_request_template.md`. `.gitignore`: agent tool config; `.cursor/settings.json` untracked.

## Verification

- `pnpm typecheck` ✅. `pnpm build` ✅. `pnpm lint` ❌ same 2 pre-existing errors (R-01), nothing new.
- `pnpm n8n status` ✅ (7 remote, 1 versioned). `pnpm n8n check` ✅. `bash -n export-from-docker.sh` ✅.
- `pnpm db:start`: 0001–0004 + seed applied. psql confirms the 0004 data fix and column comment. `pnpm db:types` → typecheck ✅.
- GitHub protection read back via API: main `{reviews:1, checks:[newman], force:false, delete:false}`, develop `{reviews:0, checks:[newman], force:false}`.
- **Not verified:** n8n stack start from the new location (blocked until the owner moves `.env`); `pnpm postman:test` (CI will run it on the PR); cloud `db push` (owner).

## Follow-ups

- Owner to-do list in `00-project-state.md` (move `.env`, `/mcp` auth, cloud link + repair + push 0004, Q-03).
- Next agent items, in order: R-01 → R-03 → N-03/N-04 (live workflow bugs G-01…G-05) → R-05 → R-13.
- Deny rules were created mid-session. They take effect in new Claude Code sessions.
