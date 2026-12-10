# R-05: job-aware waiting instead of a 10 s client timeout

- Date: 2026-12-10
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `refactor/R-05-job-aware-waiting` → `develop`
- Items: R-05 ✅, N-R2 mitigated, N-04 scope extended (late-write guard)

## What changed

- `PlannerDTO.latestJob` (`GenerationJob`: id, type, status, error, createdAt, updatedAt) from `repo.getLatestJob`. The memory store's jobs got timestamps.
- `dal.reconcileWaitingMenu(menuId)` decides on the server. If the menu isn't busy, nothing happens. Otherwise it recovers when the latest job is `error`, when it's `queued`/`running` with no update for `JOB_STALE_MS` (env, default 120 s; the job is then marked `error` with a readable message), when it's `done` but left the menu busy for 15 s, or when there's no job at all. A slow but alive job is left alone.
- `pollPlannerAction` replaces `recoverWaitingAction`. The client polls it every 900 ms while busy (one request in flight at a time) and has no fixed deadline. When busy → not busy and the job is `error`, the job's message is shown.
- `isBusy` moved to `menu-utils.ts`. The poll and Realtime callbacks use `useEffectEvent` (React 19.2), so lint stays clean.
- `emitN8nJob`: `AbortSignal.timeout(10_000)`. The webhook answers before processing (N-03), so a hang means n8n is unreachable.
- Mock-only test knobs: `MOCK_N8N_DELAY_MS`, `MOCK_N8N_FAIL=1`.

## Verification

Headless Chrome against the **local** Supabase + mock (dev server on :3100), fresh draft → "Generate empty slots":
- `MOCK_N8N_DELAY_MS=30000`: at 15 s the menu is still `generating` (the old code recovered at 10 s). ~32 s later it's `review`, job `done`, 3 meals named, no error banner. **PASSED**
- `MOCK_N8N_FAIL=1`: the banner "Mock n8n failure (MOCK_N8N_FAIL=1)" shows, the menu is back to `draft`, job `error`, Generate re-enabled (~2 s). **PASSED**
- `JOB_STALE_MS=5000` + 30 s delay: after ~6 s the banner reads "No progress from the workflow for 5 s. Try again.", the menu is back to `draft`, job `error`. **PASSED**
  - Observed afterwards: the still-running mock finished at 30 s and wrote names + `done` + `review` onto the recovered menu (late write). Benign here, but n8n must guard against it → added to N-04.
- `pnpm lint` ✅, `pnpm typecheck` ✅.

## Follow-ups

- N-04: late-write guard (check job still `running` before writing results), in n8n and the mock.
