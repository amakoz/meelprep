# Initial analysis + journal + n8n workflow-as-code tooling

- Date: 2026-12-10
- Agent/author: Claude Code (Opus 5.5)
- Items: created R-01…R-18, F-01…F-10, N-01…N-09, Q-01…Q-08

## Goal

Gather everything agents need to take over new features, the refactor, and the n8n layer (previously edited only by clicking in the local n8n UI).

## What changed

- `docs/journal/` (this journal): state snapshot, codebase map, n8n spec/write matrix, refactor and feature backlogs, open questions.
- `n8n/README.md`, `n8n/scripts/n8n.mjs` (public-API sync: status/pull/push/diff/activate/executions/execution/check/import-dir/credentials-manifest), `n8n/scripts/export-from-docker.sh` (CLI export, stack running or stopped; encrypted credential export stays in a temp dir).
- `package.json` scripts: `typecheck`, `n8n`, `n8n:export-docker`.
- `AGENTS.md`, `docs/ai/README.md`, `docs/plan.md`: pointers to the journal and the n8n tooling.
- No app code, schema or workflow changed.

## Verification

- `pnpm exec tsc --noEmit` ✅. `pnpm lint` ❌ 2 errors + 1 warning in `PlannerApp.tsx:64-71` (pre-existing → R-01).
- `n8n.mjs` exercised on a scratch copy with a synthetic export: volatile fields stripped (`versionId`, `updatedAt`, `pinData`), keys sorted, nodes sorted, tags flattened, JWT in a Set node flagged (exit 2), manifest keeps only id/name/type, unreachable API gives a clear error. `export-from-docker.sh` passes `bash -n`.
- **Not verified:** export against the real n8n volume (Docker run not permitted → Q-01), API calls against a live instance, `pnpm build`, Postman suite.

## Findings worth remembering

- Postman contract requires `200 {"ok":true}` in < 2 s, which contradicts the docs' "respond when last node finishes" (N-R1).
- The 10 s client timeout will reset menus during real LLM runs (N-R2 → R-05).
- Server code uses the service-role client for everything when the key is set. RLS is not exercised server-side (R-08).
- `repo.ts` mixes data access with mock processor logic (R-04) and dual-path branches (R-02).

## Follow-ups

Q-01 (export), Q-02 (which Supabase), Q-04 (env example) unblock the n8n track. R-17 (commit pending work) first.
