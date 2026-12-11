# F-05: job progress and readable errors, plus N-06 published (roadmap P0)

- Date: 2026-12-11
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `feat/F-05-job-progress` → `develop`
- Items: F-05 ✅, N-06 live, roadmap P0 done

## Goal

Roadmap phase 0: put N-06 live, then finish F-05. R-05 already showed the job's raw error when a busy menu recovered. Still missing: progress while a job runs, readable messages, and the error after a reload.

## What changed

**N-06 rollout (production):**
- The Supabase MCP (read-only) listed cloud migrations 0001–0004 + `20261210134710_n06_shopping_rpcs`, so the owner had already pushed the migration.
- `pnpm n8n diff` showed no differences for both MeelPrep workflows. `pnpm n8n activate n8n/workflows/meelprep-process-job.json` published the child ("● MeelPrep - Process job is now active"). `pnpm n8n pull` gave no git diff, and `pnpm n8n check` passed.
- Not verified: which version was published before (that needs the API key from `.env.local`, which agents may not read), and a real cloud shopping run.

**F-05 (app):**
- `src/lib/job-status.ts` (new, pure):
  - `jobProgressLabel(job, now)`: "Generating meal names… 12 s", "Building the shopping list: waiting for the workflow…". `now = null` leaves out the seconds, so server and client render the same text.
  - `friendlyJobError(raw)`: strips "Generation failed:" and maps AI busy (429/503/quota), n8n unreachable (fetch failed / abort / timeout), webhook 401, DB/PostgREST and unreadable LLM JSON to one sentence, with the raw text as `detail`. Unknown text passes through.
  - `recentJobError(job, now)`: a job error from the last 10 min (`RECENT_ERROR_MS`).
- `src/data/dal.ts`: `getRecentJobError(planner)` (null while busy). `src/app/page.tsx` passes it as `initialError`. `Date.now()` lives in the data layer, because the React Compiler purity lint rejects it in a component.
- `PlannerApp.tsx`: while busy, a `role=status` line shows the label, updated by a 1 s ticker. Otherwise a `role=alert` banner shows the message, *Details* (raw text) and a dismiss ×. `setError` accepts a string or a `FriendlyError`, so existing call sites didn't change.

## Verification

- `pnpm lint` ✅, `pnpm typecheck` ✅, `pnpm build` ✅.
- Mapping checked with Node 26 type stripping on 9 sample texts (Gemini 503, abort timeout, fetch failed, stale message, mock failure, PGRST202, bad JSON, "unknown error", null). All mapped as intended.
- Browser smoke (playwright-core in the scratchpad, headless Chrome) on a **production build** on :3100 against the **local** Supabase + mock with `MOCK_N8N_DELAY_MS=6000 MOCK_N8N_FAIL=1`. The owner's own `next dev` on :3001 blocks a second dev server in the same folder (Next 16). New menu → Generate:
  - status line "Generating meal names… 1 s"
  - banner "Mock n8n failure (MOCK_N8N_FAIL=1)", and the button returns to "Generate empty slots"
  - after a reload the banner is still shown
  - Dismiss removes it
  - no console or page errors. **PASSED**
- Gotcha for later smoke tests: Next's route announcer also has `role="alert"`. Use `[role=alert]:not(#__next-route-announcer__)`.

## Follow-ups / new findings

- Run one real shopping list on the cloud and check `pnpm n8n executions n8n/workflows/meelprep-process-job.json` for the N-06 branch.
- No unit-test runner for `src/` yet (R-13). `job-status.ts` is pure and a good first target.
