# Refactor backlog

Priority: **P0** do first (unblocks safe agent work) · **P1** before big features · **P2** when touching the area · **P3** nice to have.
Each item: problem → change → done when. Mark progress `[x]` and link the log entry.

## Suggested order

R-17 → R-03 → R-01 → R-13 → R-07 → R-05 → R-04 → R-02 → R-06 → (R-08 before Auth) → rest

---

### P0

- [ ] **R-17 Commit the pending work.** _In progress: PR `chore/agent-foundation` → develop (log 2026-12-10-foundation)._ Postman/OpenAPI suite, `isN8nPayload`, docs, plus the new `n8n/` + `docs/journal/` are uncommitted on `main`.
  Done when: clean `git status`, and these land as separate commits (postman, n8n tooling + journal).

- [x] **R-03 CI runs lint + typecheck** _Done 2026-12-10 ([log](log/2026-12-10-R-03-ci-checks.md)): steps in the required `newman` job. `typecheck` now runs `next typegen` first (clean checkouts lack `LayoutProps`). DB drift moved to R-20._ (+ `pnpm n8n check`, and `supabase db reset`/type-drift check later). `.github/workflows/postman.yml` only builds and runs Newman, so lint errors pass CI today.
  Change: add `pnpm lint` and `pnpm typecheck` steps (or a separate `checks` job) before build.
  Done when: CI fails on lint/type errors. Requires R-01 first or CI goes red.

- [x] **R-01 Fix `PlannerApp.tsx` lint errors (64–71).** _Done 2026-12-10 ([log](log/2026-12-10-R-01-planner-lint.md)): `key={initial.menu.id}` in `page.tsx`, sync effect removed, ref updated in an effect. Lint clean, smoke 4–5 passed in a browser._ `menuIdRef.current = …` during render, `setData(initial)` inside an effect to re-sync on menu change, missing dep.
  Change: in `page.tsx` render `<PlannerApp key={initial.menu.id} initial={initial} />` so a menu switch remounts. Delete the sync effect. Update the ref inside handlers or an effect, not during render. Check `openMenu` (client `router.replace`) still works: the `key` changes only after the RSC re-renders.
  Done when: `pnpm lint` is clean, and the AGENTS.md smoke steps 4–5 (New menu, history switch) still pass.

- [x] **R-05 Job-aware waiting instead of a 10 s client timeout.** _Done 2026-12-10 ([log](log/2026-12-10-R-05-job-aware-waiting.md))._ `PlannerApp.tsx:35,91-107`. After 10 s the client calls `recoverWaitingAction`, which resets the menu while a real n8n/LLM run is still going (see `02-n8n-layer.md` N-R2).
  Change: drive the UI from the latest `generation_jobs` row for the menu (`queued/running/done/error`). Recover only when the job is `error`, or stale past a configurable limit (e.g. `JOB_STALE_MS`, default 120 s, based on `updated_at`). Show `generation_jobs.error` to the user. Consider moving recovery server-side (guarded by job status). Also add a `fetch` timeout in `emitN8nJob` (`AbortSignal.timeout`).
  Done when: a 30 s artificial delay in the mock (`handlers.ts` delay) completes without recovery, and a forced error recovers and shows the message.

### P1

- [ ] **R-13 Add a unit test runner (Vitest).** There are zero unit tests. Agents refactoring `repo.ts` need a net.
  Start with: `menu-utils.ts`, `isN8nPayload` (reuse `postman/webhook-cases.json`), mock `handlers.ts` against the memory store (generate fills only empties, no duplicate names, shopping aggregation × portions, `used_for`, manual items kept, sort order).
  Done when: `pnpm test` runs in CI. Adds devDeps (confirm with the human: Q-07).

- [x] **R-07 Supabase CLI workflow.** _Done 2026-12-10: CLI 3.6 devDep, `supabase/config.jsonc` (ports 554xx), `pnpm db:*`, generated types, migrations verified locally. Remaining owner step: link + `migration repair --remote` + `db push --remote` on cloud (00-project-state → Owner to-do)._ Original: Migrations are pasted into the dashboard by hand. `database.types.ts` is hand-edited. There's no local DB for agents.
  Change: `supabase init` (custom ports: a `dbam` CLI stack already uses the defaults on this machine), keep `supabase/migrations/` as is, add `pnpm db:types` (`supabase gen types typescript`), and document `supabase db push` for the remote project.
  Done when: an agent can `supabase start`, apply 0001–0003, run the app against it, and regenerate types with no diff. Depends on Q-02.

- [ ] **R-04 Move mock-only logic out of `repo.ts`.** `repo.ts` imports `lib/n8n/catalog.ts`. `upsertRecipeFromCatalog`, `ensureMealRecipeForShopping`, `fillGeneratedSlots` and the synthetic "1 pcs <meal name>" fallback are processor logic, not data access.
  Change: `src/lib/n8n/mock/` (handlers + catalog + recipe helpers) calls generic repo primitives (`upsertRecipe`, `replaceRecipeIngredients(recipeId, items)`, `updateMeal`).
  Done when: `repo.ts` has no import from `lib/n8n/*`, and behavior is unchanged (R-13 tests).

- [ ] **R-02 Split `repo.ts` (1516 lines) behind an interface.** Every function branches `if (!client) memory… else supabase…`.
  Change: define `PlannerRepository` (menus, meals, recipes, shopping, jobs, favorites, history). Add `SupabaseRepository` and `MemoryRepository` implementations, split by domain (`src/data/repo/{menus,meals,…}.ts`). Pick the implementation once. Keep the current export names via a barrel during migration so `dal.ts`/`handlers.ts` change last.
  Done when: no dual-path branches inside functions, files under ~300 lines, tests (R-13) green, and both modes smoke-tested.

### P2

- [ ] **R-06 Write-side Postgres RPCs shared by mock and n8n.** _Started by N-06 (2026-12-10): `mp_shopping_plan` + `mp_write_shopping_list` exist and n8n uses them. The mock still writes in TypeScript; names/menu RPCs not started._ Today n8n must hand-replicate multi-table writes (see the write matrix). They aren't transactional, and the code issues N+1 inserts.
  Change: a migration with `security definer` functions, e.g. `mp_apply_meal_names(job_id, jsonb)`, `mp_write_shopping_list(job_id, jsonb)`, `mp_fail_job(job_id, text)` that also handle status + recovery. The mock and n8n (one HTTP/Supabase RPC node) both call them.
  Done when: the mock uses only RPCs for processor writes, and the n8n workflow uses the same RPCs. This makes parity structural.

- [ ] **R-08 Real data-access boundaries (prerequisite for Auth / F-04).** `sb()` → `createWriteSupabase()` = service role whenever the key is set, so RLS is bypassed for **all** server reads/writes. `createServerSupabase` is unused. `getMenuSnapshot`, meal/shopping updates take ids without ownership checks.
  Change: user-scoped client (RLS) for reads and user edits. Admin client only for processor writes. Ownership verified by RLS. Remove the `DEMO_USER_ID` hardwiring in `dal.ts` in favor of a `getCurrentUserId()`.
  Done when: with service role unset, the app still works for the demo user, and another user's menu id returns not found.

- [ ] **R-19 Browser smoke test in the repo.** The AGENTS.md manual smoke steps are only run by hand. R-01 used an ad-hoc Playwright script (local Supabase + mock; New menu, history switch, reload, no console errors).
  Change: add `playwright-core` (or `@playwright/test`) as a devDep and `pnpm smoke` covering steps 1–5 against `pnpm db:start` + `/api/mock-n8n`; later a CI job with `supabase start`.
  Done when: `pnpm smoke` runs all 5 steps headless and fails on console errors.

- [ ] **R-20 CI: migrations apply + generated types don't drift.** Run `supabase start` (or `supabase db start`) in CI, then `pnpm db:types` and `git diff --exit-code src/lib/supabase/database.types.ts`.
  Done when: a migration that breaks `db reset`, or a schema change without regenerated types, fails CI. Keep it inside the `newman` job or ask the owner to make a new job a required check (agents can't change protection, D-01).

- [ ] **R-16 Slim `PlannerApp.tsx` (424 lines).** Extract `usePlannerSync` (poll + Realtime + job wait), `useSettingsQueue` (350 ms debounce), and action handlers. Do it together with R-01/R-05.

- [ ] **R-09 Polling cost.** Each 900 ms poll calls `getPlannerSnapshot` → full DTO including `listMenuHistory` (up to 40 menus + meals + lists + items = 4 queries) and favorites. Realtime also triggers a full refresh per row event (n rows → n refreshes).
  Change: a light `getMenuState(menuId)` for polling, refresh history only on status transitions, and debounce Realtime refreshes (~150 ms).

- [ ] **R-10 Batch writes.** `setMealsRegenerating` (loop), `replaceRecipeIngredients` (insert per row), `fillGeneratedSlots` (sequential), `resizeMenuSlots` (insert/delete per row). Mostly absorbed by R-02/R-06.

- [ ] **R-11 Single contract source.** `contracts.ts` types + hand-written `isN8nPayload` + `postman/MeelPrep.openapi.yaml` + n8n validation can drift.
  Option: a zod schema → infer types → generate OpenAPI (adds a dependency: Q-07). At least add a test asserting `webhook-cases.json` expectations against `isN8nPayload`.

- [ ] **R-12 Webhook client hardening.** No timeout/retry in `emitN8nJob`. The mock route defaults the secret to `"dev-webhook-secret"` when the env is unset, while the client sends no header in that case (OK for the in-process mock, confusing over HTTP). Document or unify.

### P3

- [ ] **R-14** `approveAndShop` writes `approved` then immediately `shopping`. Either drop `approved` from the flow or let the processor own `shopping`.
- [ ] **R-15** Slot list duplicated (`contracts.ts` `mealSlots`, `repo.ts` `insertMealSlots`/`resizeMenuSlots` literals vs `MEAL_SLOTS`). Use `MEAL_SLOTS` everywhere.
- [ ] **R-18** `sb()` creates a new Supabase client per call. Memoize per request (`cache`) or module-level for the admin client.
