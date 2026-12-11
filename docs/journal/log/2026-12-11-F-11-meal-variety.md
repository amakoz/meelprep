# F-11: more varied meals

- Date: 2026-12-11
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `feat/F-11-meal-variety` → `develop`
- Items: F-11 ✅, F-18 (new), Q-12 (note)

## Goal

Roadmap phase 1, item 2. With no wishes, Gemini keeps returning the same dishes (cloud: 5 of 7 breakfasts were jajecznica). Vary the prompt input, because an LLM seed makes output repeatable and Gemini 3 ignores temperature (`06-roadmap.md` §1.1). The owner approved the plan in chat: avoid the last 7 days (favorites may return), a seeded theme per slot, 5 candidates with a random pick, a season hint, and a measurement script.

## What changed

**Contract:** `GenerateMenuPayload.variety?: VarietyHints` (`src/lib/n8n/contracts.ts`), one optional object, so the app and n8n can roll out in either order and F-16 can add a `level` later:

| Field | Bounds |
| --- | --- |
| `seed` | uint32 |
| `themes_version` | ≥ 1 (now 1) |
| `season` | winter / spring / summer / autumn |
| `avoid_names` | ≤ 40 strings × 120 chars (`MAX_AVOID_NAMES`, `MAX_MEAL_NAME_LENGTH`) |
| `inspiration[]` | `{ slot, position, themes ≤ 3 × 80 chars }` |

`isN8nPayload` and n8n *Validate payload* check the same rules.

**App:**
- `src/lib/variety.ts` (new, pure): `mulberry32`, `newVarietySeed` (crypto), `seasonFor` (Poland), versioned theme pools (breakfast base + style, dinner protein + cuisine or method, supper format + cuisine). Themes that clash with diet tags are filtered out (vegetarian/vegan → no meat/fish, vegan/dairy_free → no dairy, gluten_free → no bread/pasta/pierogi, low_fat → no breaded and fried). Each pool is drawn without replacement within a run. Also `normalizeAvoidNames` and `buildVarietyHints`.
- `repo.ts` `getRecentMealNames`: names on the user's menus with `created_at` ≥ now − 7 days (`VARIETY_AVOID_DAYS`), newest first, without this menu, empty slots, `source='favorite'`, favorite recipe ids and favorite names. Supabase (embedded `menus!inner` filter) and the in-memory store.
- `dal.ts` `startGenerateMenu` puts `variety` in the payload, so it lands in `generation_jobs.request` (replayable).

**n8n** (pulled first, no drift; **not pushed yet**):
- *Generate meal names*: adds the avoid list ("not another version of the same core dish"), the season and the per-slot themes (diet tags and wishes win), and asks for **5** clearly different candidates in no particular order. Reads `variety` with `||` fallbacks, so payloads without it still work.
- *Pick unique names*: seeded `mulberry32(seed ^ 0x9e3779b9)` (`PICK_SALT`), random pick in tiers: (1) name and dish family not recent and family not already on the menu, (2) name not recent, (3) any unused. Without `variety` it uses `Math.random()`. A job never fails only because everything was recent.
- *Validate payload*: `isVariety`.

**Mock:** `pickCatalogMeals` takes `avoidNames` (soft) and `random`. `handleGenerateMenu` passes `variety.avoid_names` and the seeded PRNG. Themes and season are ignored (documented divergence, no LLM).

**Measurement:** `scripts/variety-report.mjs` (`pnpm variety:report rows.json [--last N] [--json]`): dish family share per slot (≤ 30 %) and exact repeats within 7 days, favorites ignored. Exit 1 = target missed. The export SQL is in the header.

**Postman:** OpenAPI `VarietyHints` schema + example. The collection's happy-path *Generate menu* sends `variety`, and a new *Reject invalid variety* (seed −1 → 400). `webhook-cases.json` +3 (valid → 200, 41 avoid names → 400, unknown season → 400).

**Tests:** `n8n/tests/code-nodes.test.mjs`: the pick is random across seeds but always valid, the same seed gives the same pick, the avoid tiers and fallback work, and a second slot avoids a family already picked in the run. The *Validate payload* variety bounds are checked. `n8n/tests/variety-report.test.mjs`: `dishFamily` and the report.

**Docs:** README (user flow + payload), `docs/plan.md` (shipped + risk), `docs/ai/n8n.md` (field table, pick tiers, measuring), `02-n8n-layer.md`, backlog/roadmap/state, Q-12 note.

## Verification

- `pnpm lint` ✅, `pnpm typecheck` ✅, `pnpm n8n check` ✅, `pnpm test:n8n` ✅ 13/13, `pnpm build` ✅.
- Theme draw (ad-hoc, scratch copy of `variety.ts` run with Node type stripping): deterministic for a seed. Over 2000 seeds with `vegan` + `gluten_free`: 0 conflicting themes, and the same dinner protein never came up twice in one run.
- Production build on :3100 (local Supabase after `pnpm db:reset`, mock): headless Chrome, 5 × (New menu → Generate empty slots). All jobs `done`. Every request has `variety` (uint32 seed, all seeds distinct, `themes_version` 1, `season` winter, one inspiration per empty slot). `avoid_names` held every earlier non-favorite name (0 → 2 → 5 → 6 → 8), favorites (Overnight oats, Lentil stew, Tomato soup) never appeared in it and could still come back, no picked name was in the avoid list, no console errors. A first run flagged the favorites as "missing from avoid_names". That was a mistake in the smoke check, not the code.
- Newman on the same build: *Webhook contract* 9 requests / 36 assertions, *Data-driven* 12 iterations / 48 assertions, 0 failed.
- Baseline: `pnpm variety:report` on the cloud's 10 menus with generated meals (Supabase MCP, read-only) → FAIL (breakfast jajecznica 6/9 = 67 %, supper sałatka 5/11 = 45 %, dinner kotlet schabowy 4/11 = 36 %, "Sałatka grecka z serem feta" twice within 7 days).
- **Not verified:** the in-memory fallback path of `getRecentMealNames` through the UI (CI covers only build + webhook). Real Gemini runs need the workflows pushed (below).

## Follow-ups / new findings

- **Agent, after merge:** `pnpm n8n push` (child `Process job` first, then `Generate menu`), `pnpm n8n activate`, `pnpm n8n pull` → no diff. Then 10 menus in a row on the cloud with the same settings, and `pnpm variety:report --last 10` must PASS. Record it in a new log entry.
- Dish family is a heuristic. "Sałatka z X" variants all count as "sałatka", which is strict for supper. Plain word variants ("kotlet" vs "kotlety") count as different families. If the live check shows it misleading, ask Gemini for a `dish_family` field instead.
- New **F-18**: `regenerate_meals` could use `variety` too. Not done, because regenerate with a user note should probably keep "best first".
- Q-12 is still open for the thrift trade-off and F-16. The 7-day window is one constant.
