# F-16: "How adventurous?" slider (Classic … Wild)

- Date: 2026-12-11
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `feat/F-16-variety-level` → `develop` (built in a git worktree, so the owner's `next dev` on :3001 kept serving `develop`)
- Items: F-16 ✅, Q-12 (partly answered)

## Goal

The owner, after the F-11 live run (0 of 30 dishes were Polish classics): "maybe lets add some slider or other UI solution to manage how classic or how crazy the food should be".

## What changed

**DB:** `supabase/migrations/20261211151846_f16_variety_level.sql`: `menus.variety_level smallint not null default 2`, check `menus_variety_level_range` (0–4), column comment. `database.types.ts` regenerated (diff = the new column only).

**Levels** (`VARIETY_LEVELS` in `src/lib/constants.ts`): 0 Classic · 1 Mostly classic · 2 Balanced (default) · 3 Adventurous · 4 Wild. Five stops instead of the roadmap's three, because the owner asked for a range ("how classic or how crazy").

**Theme draw** (`src/lib/variety.ts`, `VARIETY_THEMES_VERSION` 1 → 2):
- Cuisines split into Polish (3), near/European (9) and far (12). Weights [Polish, near, far] per level: 100/0/0, 70/30/0, 45/30/25, 15/40/45, 0/25/75. Level 3 ≈ the F-11 behaviour.
- "Bold" themes (tofu, tempeh, hummus) are left out at levels 0–1.
- Level 4 adds a third theme per slot from `TWISTS` (fusion, street food, fermented, sweet-savoury…).
- `normalizeVarietyLevel` clamps anything to 0–4 (default 2). The server actions pass through `dal.persistSettingsAndResize`, which clamps.

**Contract:** `VarietyHints.level?: number` (0–4, optional on the wire). `isN8nPayload` and n8n *Validate payload* check it.

**App:** `Menu.varietyLevel`. `saveMenuSettings` writes `variety_level`. `createDraftMenu` copies the level of the user's latest menu (`latestVarietyLevel`), so the choice sticks across menus without a profile table. `AiPanel`: a native range input (`#variety-level`, keyboard and screen-reader friendly, `aria-valuetext` = label + hint), with the current level name, Classic/Wild ends and a one-line hint. Approved menus show the level read-only. `PlannerApp` sends it through the existing 350 ms settings debounce and with Generate / Build shopping list.

**n8n** (`Generate meal names`): a new prompt line, "How adventurous the dishes should be: <level text>. Keep every candidate within this level." It falls back to "not set, use your judgement" when `level` is missing. *Validate payload* accepts `level`. **Not pushed:** it waits for the cloud migration (see Follow-ups).

**Mock:** ignores `level`. It has no themes or prompt (documented divergence).

**Postman:** OpenAPI `level` + example (`themes_version: 2`). The happy path sends `level: 2`. Data-driven +2 (level 0 → 200, level 5 → 400).

**Docs:** README, `docs/plan.md`, `docs/ai/n8n.md`, `docs/ai/supabase.md`, `02-n8n-layer.md`, backlog, roadmap, Q-12, project state (owner to-do).

## Verification

- `pnpm lint` ✅, `pnpm typecheck` ✅, `pnpm build` ✅, `pnpm n8n check` ✅, `pnpm test:n8n` ✅ 15/15 (+ level bounds and a test that renders the prompt's level expression for 0, 2, 4 and for a missing level).
- `pnpm db:reset` applied the migration cleanly. `pnpm db:types` diff = `variety_level` only.
- n8n drift check before editing: `pnpm n8n diff` from the main folder (on `develop`) → "No differences" for both, and the files equal the worktree's.
- Theme draw (ad-hoc, 3000 seeds × 3 slots per level): Polish share of cuisine themes 100 / 70 / 45 / 14 / 0 %. Bold themes 0 at levels 0–1. Twists only at 4 (every slot, 3 themes). Deterministic per seed.
- Production build on :3100 (local Supabase after reset, mock), headless Chrome, **18/18 checks**: a fresh draft starts at Balanced. Home → Classic, and the hint follows. `variety_level` 0 saved (debounced) and kept after a reload. Generate → `request.variety.level` 0, `themes_version` 2, cuisine themes only Polish, no bold themes or twists. New menu copies Classic. End → Wild → generate → level 4, every slot has a twist, no Polish themes. Approve → read-only "Wild". The history link back shows Classic. No console errors. Screenshot checked: the slider sits between diet tags and wishes, styled like the panel.
- Newman on the same build: *Webhook contract* 9 requests / 36 assertions, *Data-driven* 14 iterations / 56 assertions, 0 failed.
- **Not verified:** real Gemini per level (needs the cloud migration first). The in-memory fallback path through the UI.

## Follow-ups / new findings

- **Owner:** `pnpm exec supabase db push --remote` for `20261211151846_f16_variety_level`. Until then, `develop` (after this merge) fails to create or save menus against the cloud. Your running `next dev` on :3001 keeps working until that folder pulls `develop`.
- **Agent, after the push:** `pnpm n8n push` + `activate` (child first), `pull` → no diff. Then generate a few menus at Classic and at Wild on the cloud and compare. Check with `pnpm variety:report` that Classic still passes the 30 % family target (a narrower cuisine pool may bring jajecznica/schabowy back more often).
- Q-12 still open: the repeat window (7 days) and the thrift trade-off.
