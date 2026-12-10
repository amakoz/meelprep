# Feature backlog

Source: `docs/plan.md` "In progress / next" (marked **plan**) and gaps found in the 2026-12-10 analysis (marked **found**).
Before starting a feature: check its dependencies, and add a log entry when done. Docs duty applies (README, plan.md, docs/ai).

| Id | Feature | Source | Layer | Depends on | Notes |
| --- | --- | --- | --- | --- | --- |
| F-01 | Real LLM name generation (generate + regenerate) | plan | n8n | N-03, N-04, R-05 | Names only, JSON output, diet tags, note, dedupe. Spec: `02-n8n-layer.md` |
| F-02 | LLM ingredients on cache miss + always write `used_for` | plan | n8n | F-01 | Per-portion quantities, fixed category enum |
| F-03 | pgvector cache-hit before LLM | plan | n8n + DB | F-02, Q-03 | `recipes.embedding vector(1536)` + HNSW already exist. Needs a `match_recipes(query_embedding, threshold, slot, tags)` RPC migration. Write embedding on insert |
| F-04 | Supabase Auth UI | plan | app + DB | R-08 | `current_app_user_id()` already prefers `auth.uid()`. Need a profile row on signup (trigger) and to drop `DEMO_USER_ID` in dal |
| F-05 | Show job errors and progress in UI | found | app | R-05 | Read `generation_jobs.error`. Today the user sees a generic "No response from n8n" |
| F-06 | Unit normalization in shopping aggregation | found | n8n (+ mock) | F-02 | Key is `name|unit`, so `200 g` + `0.5 kg` of the same item don't merge. LLM output will make this common |
| F-07 | Shopping list check-off / share | found | app + DB | — | Needs a `checked boolean` column + migration |
| F-08 | Recipe instructions | plan (out of v1) | n8n + app | F-02 | |
| F-09 | Weekly calendar | plan (out of v1) | app + DB | R-02 | Big schema change (menus per day) |
| F-10 | Calories / macros | plan (out of v1) | n8n + DB | F-02 | |

Pick-up guidance:

- n8n features (F-01…F-03, F-06) follow the agent loop in `n8n/README.md`, and must keep mock parity or explicitly document the divergence.
- App features must keep the in-memory fallback working (CI runs without Supabase).
