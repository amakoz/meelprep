# Feature backlog

Source: `docs/plan.md` "In progress / next" (marked **plan**) and gaps found in the 2026-12-10 analysis (marked **found**).
Before starting a feature: check its dependencies, and add a log entry when done. Docs duty applies (README, plan.md, docs/ai).

| Id | Feature | Source | Layer | Depends on | Notes |
| --- | --- | --- | --- | --- | --- |
| F-01 | Real LLM name generation (generate + regenerate) | plan | n8n | N-03, N-04, R-05 | Names only, JSON output, diet tags, note, dedupe. Spec: `02-n8n-layer.md` |
| F-02 | LLM ingredients on cache miss + always write `used_for` | plan | n8n | F-01 | Per-portion quantities, fixed category enum |
| F-03 | pgvector cache-hit before LLM | plan | n8n + DB | F-02, D-08 | `recipes.embedding vector(1536)` + HNSW already exist. Needs a `match_recipes(query_embedding, threshold, slot, tags)` RPC migration. Write embedding on insert |
| F-04 | Supabase Auth UI | plan | app + DB | R-08 | `current_app_user_id()` already prefers `auth.uid()`. Need a profile row on signup (trigger) and to drop `DEMO_USER_ID` in dal |
| ~~F-05~~ ✅ | Show job errors and progress in UI | found | app | R-05 | Done 2026-12-11 ([log](log/2026-12-11-F-05-job-progress.md)): progress line, readable errors with details, error kept after reload |
| F-06 | Unit normalization in shopping aggregation | found | n8n (+ mock) | F-02 | Key is `name|unit`, so `200 g` + `0.5 kg` of the same item don't merge. LLM output will make this common |
| F-07 | Shopping list check-off / share | found | app + DB | — | Needs a `checked boolean` column + migration. _Absorbed into F-14 (roadmap 2026-12-11)_ |
| F-08 | Recipe instructions | plan (out of v1) | n8n + app | F-02 | |
| F-09 | Weekly calendar | plan (out of v1) | app + DB | R-02 | Big schema change (menus per day) |
| F-10 | Calories / macros | plan (out of v1) | n8n + DB | F-02 | Split into S-01 → F-10a (show kcal) → F-10b (daily target). See `06-roadmap.md` §1.3 |
| ~~F-11~~ ✅ | Meal variety: `avoid_names` from recent menus + seeded `inspiration` themes + random candidate pick | owner 2026-12-11 | contract, dal, n8n, mock, Postman | F-15 (same contract) | Done 2026-12-11 ([log](log/2026-12-11-F-11-meal-variety.md)): one optional `variety` object (seed, themes_version, season, avoid_names, inspiration), 5 candidates, seeded tiered pick, `pnpm variety:report`. Live 2026-12-11: 10 menus in a row PASS ([log](log/2026-12-11-F-11-live.md)) |
| F-12 | App shell + navigation (Plan / Shopping / Favorites) | owner 2026-12-11 | app | — | Keep the in-memory fallback working |
| F-13 | `/favorites` page: list by slot, search, un-favorite, add to current menu | owner 2026-12-11 | app + repo | F-12 | Editing (notes, own ingredients) waits for Q-14 |
| F-14 | `/shopping` + `/shopping/[menuId]` with check-off and copy | owner 2026-12-11 | app + DB | F-12 | Absorbs F-07. One list per menu (Q-13). Multi-menu merge comes with F-09 |
| ~~F-15~~ ✅ | Custom instructions before `generate_menu` (`menus.instructions`, payload `instructions`) | owner 2026-12-11 | migration, contract, app, n8n, mock, Postman | — | Done 2026-12-11 ([log](log/2026-12-11-F-15-menu-instructions.md)): per-menu wishes ≤ 300 chars, JSON-quoted in the prompt, diet tags and format win. Optional on the wire |
| ~~F-16~~ ✅ | Variety level setting: "How adventurous?" slider, 0 Classic … 4 Wild | roadmap, owner asked 2026-12-11 | migration, app, contract, n8n, Postman | F-11 | Done 2026-12-11 ([log](log/2026-12-11-F-16-variety-level.md)), live the same day ([log](log/2026-12-11-F-16-live.md)). Five stops rather than three. Ingredient reuse (thrift) is not part of it: still Q-12 |
| F-18 | `regenerate_meals` uses `variety` too (avoid list + a theme per replaced meal) | F-11 follow-up 2026-12-11 | contract, dal, n8n, mock, Postman | F-11 | Regenerate keeps "best first" today: with a user note the top candidate is usually what was asked for. Decide whether the note should override the random pick |
| F-17 | `regenerate_meals` inherits the menu's wishes (`instructions` in its payload + prompt, next to `note`) | F-15 follow-up 2026-12-11 | contract, dal, n8n, Postman | Q-11 | Q-11's default says yes. Not shipped with F-15 because Q-11 is still open |
| S-01 | Spike: calorie data source and accuracy → a decision record (next free D-id) | owner 2026-12-11 | docs + prototype | — | Compare LLM-per-meal vs LLM-per-ingredient-cached vs USDA. Two-phase AI clash, see roadmap §1.3 |

Roadmap and ordering for F-11…F-16 and S-01: [`06-roadmap.md`](06-roadmap.md).

Pick-up guidance:

- n8n features (F-01…F-03, F-06) follow the agent loop in `n8n/README.md`, and must keep mock parity or explicitly document the divergence.
- App features must keep the in-memory fallback working (CI runs without Supabase).
