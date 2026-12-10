# N-04: job lifecycle by job_id, error path, late-write guard

- Date: 2026-12-10
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `n8n/N-04-job-lifecycle` → `develop`
- Items: N-04 ✅ (fixes G-02, G-03, G-10, G-11), N-08 partly, N-10 added, D-10, mock parity

## What changed

- **Split** into `MeelPrep - Generate menu` (parent, same id + webhook path) and new `MeelPrep - Process job` (child, `2EWEFXQcOgW2uQxg`, active). Diagrams in `02-n8n-layer.md`.
- Parent: after the 200, `Mark job running` (WHERE id=job_id) → `Run job` (Execute Workflow, error output) → `Mark job done` / `Mark job failed` (both WHERE id=job_id AND status=running). Unknown job ids stop at `Mark job running` (0 rows), so no LLM call.
- Child: the old branches without `Generation running/done/done1` (the `menu_id` filters were G-02/G-03). Reads the payload from the job row. Late-write guard before writes. Switch fallback → no-op (regenerate until N-05). Gemini nodes retry 3× / 2 s.
- **Model change:** `Generate products` moved `gemini-3.1-flash-lite` → `gemini-3-flash-preview` (flash-lite: 503 on every call during testing; D-08 update).
- Mock parity (`handlers.ts`): late-write guard after the simulated work. done/error only while `running` (`setJobStatus(…, onlyIf)`), new `repo.getJobStatus`.
- n8n instance: credential **"Supabase local (dev)"** (local stack, well-known CLI demo key) for test copies.

## Verification

Throwaway copies of both workflows (local credential, path `meelprep-n04-test`) driven **through the app** (dev server :3100 → n8n → local Supabase), real Gemini, headless Chrome:
- `unknown`: valid payload with random ids → `200 {"ok":true}`, child not executed. **PASSED**
- `flow`: generate_menu → 3 Polish names, job done, menu review. A pre-inserted old `done` job on the same menu was untouched (G-02). regenerate_meals → job done via fallback, app restored the menu in ~15 s. generate_shopping → 20 Polish items with `used_for`, list ready, menu `shopping`, job done. **PASSED** (with the products model switch)
  - Bugs found and fixed on the way: (1) a child without output items never reached `Mark job done` (job stuck `running`). (2) `alwaysOutputData` on `Run job` marked a **failed** child `done`. Fixed with explicit no-op endings in the child.
- `guard`: job forced to `error` right after the click → child stopped at `Job no longer running` (execution 275), no names written, job stayed `error`, menu `draft`. **PASSED**
- `error` (model `models/does-not-exist`) → job `error` with the Gemini message, banner shown, menu `draft`. **PASSED**
- Mock: `JOB_STALE_MS=5000` + 20 s delay → recovered at ~5 s. After the late mock finished: still `draft`, 0 names, job `error` (before N-04: names were written). **PASSED**
- Real workflows: n8n-mcp `validate_workflow` valid (parent 11 nodes, child 18 nodes, 0 errors; warnings are only `executeOnce` notices). `pnpm n8n check` ✅, file = instance after pull.
- Live, side-effect-free: wrong secret → 401. Valid payload with an unknown job → 200 and the child didn't run (cloud: one no-op update).
- `pnpm lint` ✅, `pnpm typecheck` ✅.
- **Not run:** a real job on the live workflows against the cloud DB. The test copies use the same build, with only credential/path/model overrides.

## Follow-ups

- N-05 regenerate branch, N-06 shopping rules (sort_order still 0, no delete of old items, G-05…G-08), N-10 test-copy tooling.
