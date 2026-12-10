# R-01: PlannerApp lint errors

- Date: 2026-12-10
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `refactor/R-01-planner-lint` → `develop`
- Items: R-01 ✅, R-19 added

## Goal

Make `pnpm lint` clean so CI can enforce it (R-03).

## What changed

- `src/app/page.tsx`: `<PlannerApp key={initial.menu.id} …>`. A server-side menu switch (New menu redirect, `?menu=`, history select → `router.replace`) remounts the client planner with fresh state.
- `src/components/planner/PlannerApp.tsx`: removed the effect that copied `initial` into state on menu change (`set-state-in-effect`, missing dep). `menuIdRef` is now updated in an effect instead of during render (`refs` rule). `openMenu` still sets the ref in its handler, so the in-flight refresh targets the new menu.
- Behavior note: a remount also clears `error` and the favorites picker on a menu switch. Before, they leaked across menus.

## Verification

- `pnpm lint` ✅ (0 problems, was 2 errors + 1 warning). `pnpm typecheck` ✅. `pnpm build` (see PR CI).
- Browser smoke against the **local** Supabase (`pnpm db:start`) + mock webhook, dev server on :3100, headless Chrome via `playwright-core`. Covers AGENTS.md steps 4–5: New menu → URL `?menu=` changes and the history select matches. The board is fresh (a filled meal on the old menu isn't shown). History select → A shows A's meal, → B shows an empty board, and a reload keeps B. No console or page errors. **PASSED.**
- Pitfall for the next smoke author: meal names also appear in the history `<option>` labels. Filter text matches with `{ visible: true }`.

## Follow-ups

- R-19: commit the smoke script as `pnpm smoke`.
- R-03 is now unblocked.
