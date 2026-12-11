# Roadmap: variety, own pages, custom instructions, calories

_Drafted 2026-12-11 from the owner's four requests. **Owner decisions (2026-12-11):** personal/family tool (Q-09); calories informational first, target for one person (Q-10); one shopping list per menu (Q-13). Backlog ids are in [`04-feature-backlog.md`](04-feature-backlog.md), and open business decisions are in [`05-open-questions.md`](05-open-questions.md) (Q-09…Q-14). Don't start an item whose "Blocked by" question is still open._

## 1. The owner's requests, analysed

### 1.1 More varied meal generation ("seed")

**Why it repeats today** (`n8n/workflows/meelprep-process-job.json`, nodes *Generate meal names* / *Regenerate meal names*):

- The prompt is nearly the same on every run: the same slots, the same diet tags and an empty `filled` list. An LLM given the same prompt converges on its most likely answer (for Polish home cooking that means *owsianka*, *schabowy*, *kanapki*…).
- The prompt asks for 3 candidates, **best first**, and *Pick unique names* takes the first unused one. That picks the most typical name every time.
- The model knows nothing about earlier menus. "Do not repeat" applies only within one day.
- The Gemini node has no generation options set (`options: {}`).

**About a seed:** an LLM seed does the **opposite** of what we want. It makes output *repeatable*, and Gemini treats it as best effort only. Google's Firebase docs also say that Gemini 3.x models ignore `temperature` / `topP` / `topK`, so turning up temperature isn't a reliable fix either. Variety has to come from **varying the input**. A seed is still useful one level up: the app draws a random `variety_seed`, and a seeded PRNG turns it into this run's inspiration (cuisine, main protein, technique). The seed is stored in `generation_jobs.request`, so a run can be replayed and debugged.

**Proposed mechanism (F-11):**

| Lever | Where | Effect |
| --- | --- | --- |
| `avoid_names`: display names from the user's last N menus (default: last 7 days or 21 meals) | app → payload | Stops repeats across days. Biggest single win |
| `inspiration`: 1–2 themes per slot from a fixed, versioned list (cuisines, main protein, technique, season), drawn with `variety_seed` | app → payload | Moves the model off its default answer |
| Ask for 5 candidates and pick **randomly** among the valid ones, not "best first" | n8n *Pick unique names* (+ mock) | Cheap extra spread |
| Season / month hint in the prompt | n8n | Natural rotation (no asparagus in December) |
| (later) A "Classic ↔ Adventurous" setting that controls how strong the themes are | app UI + `menus` | User control. See Q-12 |

Favorites are **not** in `avoid_names`. A user who pins a favorite wants it back.

### 1.2 Separate pages for shopping lists and liked meals

Today everything lives on `/` (`PlannerApp.tsx`, 431 lines). The shopping list exists only inside an approved menu, and favorites appear only in the slot picker (`FavoritesPicker.tsx`). There's no way to un-favorite, browse or search.

Proposal:

- **App shell + navigation (F-12):** a top nav (desktop) / bottom tab bar (mobile) with *Plan* (`/`), *Shopping* (`/shopping`), *Favorites* (`/favorites`). Server components read through `dal.ts` like the home page does. The in-memory fallback must keep working (CI).
- **`/favorites` (F-13):** list grouped by slot, search, un-favorite, "Add to current menu" (puts it in the first empty slot of that slot type), and the last time it was planned. Later: notes and own ingredients (see Q-14).
- **`/shopping` (F-14):** one card per shopping list (newest first), open one at `/shopping/[menuId]`, check-off (absorbs existing **F-07**), copy/share. Merging several menus into one trip is Q-13.

### 1.3 Calories and a daily limit (research)

What this needs:

1. **Nutrition data per ingredient.** Options:
   - (a) LLM estimates kcal per meal. Cheap but ±20–30 %, and inconsistent between runs.
   - (b) Nutrition database, kcal/macros per 100 g per ingredient: USDA FoodData Central (free API, English names), Open Food Facts (packaged products), the Polish IŻŻ tables (no open API). Needs ingredient matching (Polish → DB entry) and conversion of `pcs` to grams.
   - (c) **Hybrid (recommended to evaluate first):** when an ingredient is first created, the LLM fills `kcal/protein/fat/carbs per 100 g` + `grams_per_pcs` on `ingredients`, stored once and reviewable. Meal kcal = Σ(per-portion qty × per-100 g value). Same caching model as recipes (D-11), costs nothing on reuse, accuracy ±10–15 %.
2. **A clash with non-negotiable #3 (two-phase AI).** Names are generated *before* ingredients exist, so a calorie target can't be checked at generation time with real numbers. Options:
   - **Estimate at name time:** the LLM returns `~kcal` per candidate along with names. The daily total is checked against the target ± tolerance, with the slot split e.g. 25 % / 40 % / 35 %. Precise numbers appear after shopping is built. Keeps the architecture.
   - Generate ingredients during review (for the whole menu). Accurate, but it changes the two-phase design, costs more tokens and needs a new decision record.
3. **Who the target is for:** `menus.portions` is a household count, but calorie goals are per person (Q-10).
4. **Risk / compliance:** weight and calorie goals tied to a person are health data (GDPR art. 9) once the app has real users. Add a disclaimer ("estimates, not medical advice"), and don't compute goals from body stats in v1 (Q-09).

What competitors do: Eat This Much computes targets from height/weight/activity and re-balances the plan when you swap a meal. Fitatu suggests meals within about ±100 kcal of each meal's target and lets Premium users set a different target per day.

Plan: **S-01 spike** (decision doc + a prototype on 30 real menus comparing (a) and (c)) → **F-10a** show kcal/macros per meal and per day (informational) → **F-10b** target-aware generation.

### 1.4 Custom instructions before generating

`regenerate_meals` already takes a free-text `note`. `generate_menu` has nothing.

**F-15:**

- A textarea in the AI panel ("Wishes for this menu", e.g. "something with salmon, quick breakfasts, kid-friendly supper"), max 300 characters, stored as `menus.instructions text` (migration) so history shows what was asked.
- Added to `GenerateMenuPayload` as `instructions: string` (contract, `isN8nPayload`, n8n *Validate payload*, OpenAPI + Postman, mock).
- Prompt hygiene: pass it JSON-stringified in a delimited "user wishes" field, with explicit precedence: **diet tags and output format win** over wishes. Wishes can't change the JSON shape or ask for anything other than names.
- Mock: no LLM, so it records `instructions` and ignores them (documented divergence, like the English catalog).
- Saved, reusable household preferences ("never mushrooms", "kids eat with us") come later as `profiles.preferences` (Q-11).

## 2. Comparison with existing apps

| Capability | Mealime | Eat This Much | Samsung Food | Plan to Eat | Fitatu (PL) | **MeelPrep today** |
| --- | --- | --- | --- | --- | --- | --- |
| Plan generation | Picks from curated recipes (dinners) | Auto-generates days/weeks to targets | Recipe suggestions + AI | Manual only (your own recipes) | Meal suggestions per meal | AI names per slot, human review |
| Variety control | Browse / swap | Swap meal, "recurring foods" | Suggestions | n/a | Swap suggestions | Regenerate with note. No history awareness |
| Free-text instructions | No | No (structured prefs) | Partly (AI) | No | AI text entry | Regenerate note only |
| Favorites / recipe box | Own section + collections | Recurring foods | Saved recipes + favorite shopping items | Recipe library, saved plans | Saved dishes, copy day/meal | Favorites only inside the slot picker |
| Shopping list | Own tab, auto from plan, delivery partners | Premium | Own tab, many grocery integrations | Own tab, custom categories and stores | Premium, by category | Inside the approved menu. No check-off |
| Calories / macros | Per recipe | Core feature, targets from body stats | Per recipe | Planner totals | Core feature, per-day targets | None |
| Plan horizon | Week | Day free, week premium | Week | Calendar | Day / week | One day per menu |

What to take from this:

1. **Shopping and favorites are separate tabs in every app**, so F-12…F-14 are table stakes.
2. **Calorie apps (Eat This Much, Fitatu) are built around nutrition data.** Planners (Mealime, Plan to Eat) treat calories as information. MeelPrep's edge is AI + human review, so start with informational calories (F-10a) and only then chase targets (Q-10).
3. **No mainstream planner takes free-text wishes before generating.** That plus Polish output is MeelPrep's differentiator, so F-15 deserves priority.
4. **Mealime reuses ingredients across recipes to cut waste.** Pushing variety too far works against that, which is why the variety level is a user setting (Q-12).
5. **One-day menus are the main gap** against everyone (F-09 weekly calendar) and limit the shopping page (Q-13).

## 3. Roadmap

Each line is one branch and one PR into `develop` (D-01). Contract changes ride with their feature but **must not run in parallel** with another change to `contracts.ts`.

### Phase 0: prerequisites (owner + small)

- [x] Owner: N-06 rollout. Cloud migration verified 2026-12-11 (Supabase MCP), `Process job` published by an agent the same day ([log](log/2026-12-11-F-05-job-progress.md)).
- [x] **F-05** show job errors/progress in the UI. Longer prompts mean more failure modes worth surfacing.

### Phase 1: better generation (quick wins, ~1 sprint)

| # | Item | Layers | Blocked by |
| --- | --- | --- | --- |
| 1 | ✅ **F-15** custom instructions for `generate_menu` ([log](log/2026-12-11-F-15-menu-instructions.md)). Regenerate inheriting them is F-17 (Q-11) | migration, contract, app, n8n, mock, Postman | Q-11 (scope only: per-menu v1 can start now) |
| 2 | ✅ **F-11** variety: `avoid_names` + seeded `inspiration` + random candidate pick ([log](log/2026-12-11-F-11-meal-variety.md)) | contract, dal, n8n, mock, Postman | — (after F-15 merges: same contract) |
| 3 | ✅ **F-16** variety level slider (Classic … Wild, 5 stops) ([log](log/2026-12-11-F-16-variety-level.md)) | migration, app, n8n | — (owner asked for it; thrift part of Q-12 still open) |

Success check for F-11. Exact-name uniqueness is the wrong metric, because the model varies the wording ("Jajecznica na maśle ze szczypiorkiem" / "… z szynką i szczypiorkiem") while serving the same dish. Baseline on the cloud test data (2026-12-11, 7 menus, 22 generated meals): **82 % unique exact names**, yet **5 of 7 breakfasts are jajecznica** and the same schabowy dinner came 3 times. Target: over 10 menus generated in a row with the same settings,
- no dish family (core dish, e.g. "jajecznica", "kotlet schabowy", "sałatka grecka") above **30 %** of a slot, and
- no exact name repeated within 7 days (except favorites).

F-11 needs a small measurement script (group by the first noun phrase, or ask the LLM to return a `dish_family` field next to each name). _Built 2026-12-11: `scripts/variety-report.mjs` (`pnpm variety:report`), grouping by the name up to the first preposition (≤ 3 words). Same rule in n8n *Pick unique names*. On the cloud baseline it reports FAIL: breakfast "jajecznica" 67 %, supper "sałatka" 45 %, dinner "kotlet schabowy" 36 %, one exact repeat._

### Phase 2: own pages (~1–2 sprints)

| # | Item | Layers | Blocked by |
| --- | --- | --- | --- |
| 4 | **F-12** app shell + navigation | app | — |
| 5 | **F-13** `/favorites` page | app, repo (+ unfavorite) | Q-14 for editing; list/remove can start |
| 6 | **F-14** `/shopping` + `/shopping/[menuId]` with check-off (absorbs F-07) | migration (`checked`), app, repo | — (Q-13: one list per menu) |

### Phase 3: calories (research first)

| # | Item | Layers | Blocked by |
| --- | --- | --- | --- |
| 7 | **S-01** spike: nutrition source and accuracy, a decision record (next free D-id) | docs + prototype | — (Q-09, Q-10 answered) |
| 8 | **F-10a** kcal/macros per ingredient → per meal / day / person, shown after shopping | migration, n8n RPC, mock, app | S-01 |
| 9 | **F-10b** daily kcal target in settings, estimated kcal at name time, tolerance and re-try | contract, n8n, app | F-10a |

### Later (already in the backlog)

F-04 Auth (needed before anyone other than the owner uses it; also needed for per-person calorie goals), F-09 weekly calendar (unlocks multi-day shopping), F-03 pgvector cache, F-06 unit normalisation (more important once calories use grams).

```mermaid
flowchart LR
  P0[F-05 job errors] --> F15[F-15 instructions] --> F11[F-11 variety] --> F16[F-16 variety level]
  F12[F-12 nav shell] --> F13[F-13 favorites]
  F12 --> F14[F-14 shopping page]
  S01[S-01 calorie spike] --> F10a[F-10a kcal display] --> F10b[F-10b kcal targets]
  F04[F-04 auth] -.per-person goals.-> F10b
```

Phase 2 is app-only and can run in parallel with phase 1 (different files, no contract change).

## 4. Cross-cutting rules for these items

- Every contract change: `contracts.ts` + `isN8nPayload` + n8n *Validate payload* + `postman/` OpenAPI and suites + mock, in one PR. Newman must be green.
- Every new prompt field is passed as JSON data, never concatenated as instructions (prompt injection).
- New tables/columns: a new timestamped migration + `pnpm db:types`. An agent pushes it to the cloud after merge (D-12).
- Docs duty: README, `docs/plan.md`, `docs/ai/` in the same PR.
