# Meal planner — living plan

**As-built HITL meal planner.** Next.js is a thin UI. Supabase is the source of truth. n8n (or the local mock) fills names then shopping lists.

Keep this file aligned with shipped behavior. Mirror significant updates in [`README.md`](../README.md). Agent onboarding: [`AGENTS.md`](../AGENTS.md).

---

## Shipped

- [x] SQL schema + RLS + pgvector columns (`0001_init.sql`)
- [x] Name-only recipe writes for favorites (`0002_recipes_write.sql`)
- [x] Shopping item meal attribution (`0003_shopping_used_for.sql`)
- [x] Typed Supabase clients + demo user fallback
- [x] Homepage: Breakfast / Dinner / Supper board, AI panel, HITL review, shopping
- [x] Typed n8n contracts + local mock (`/api/mock-n8n`)
- [x] Favorites picker + manual dish names on plus slots
- [x] Generate sends **empty slots only**; filled favorites preserved
- [x] Realtime + polling while jobs run; job-aware recovery: waits while the job is alive, recovers on job error or after `JOB_STALE_MS` (default 2 min) without progress, and shows the job's error
- [x] Job progress and readable errors (F-05): a progress line with the job type and elapsed seconds while busy; raw n8n/LLM errors mapped to readable messages (raw text under *Details*), dismissible, and still shown after a reload for 10 min
- [x] Wishes for this menu (F-15): a textarea in the AI panel (max 300 characters), saved as `menus.instructions` (`20261211110736_f15_menu_instructions.sql`), sent as `generate_menu.instructions` and shown read-only on approved menus. n8n passes it to Gemini as quoted data, below diet tags and the output format. The mock ignores it
- [x] Meal variety (F-11): `generate_menu.variety` carries meal names from the last 7 days (favorites excepted), two seeded themes per empty slot (cuisine / protein / method / format, filtered by diet tags), the season, and the seed. Gemini returns 5 candidates per slot; n8n picks one at random (seeded), preferring names and dish families not eaten recently. `pnpm variety:report` measures it (target: no dish family above 30 % of a slot, no exact repeat within 7 days)
- [x] Variety level (F-16): a "How adventurous?" slider in the AI panel, 0 Classic … 4 Wild, saved as `menus.variety_level` (`20261211151846_f16_variety_level.sql`, default 2 Balanced, a new draft copies the latest menu's level). Sent as `variety.level`: it weights the cuisine themes (Polish 100 / 70 / 45 / 15 / 0 %), leaves out unusual ingredients at levels 0–1, adds a twist theme at 4, and adds a style line to the Gemini prompt. The mock ignores it
- [x] Menu history as compact **select** above AI panel
- [x] **New menu** archives current and **redirects** to `/?menu=<new-id>`
- [x] **Skip generation** — fully filled draft → **Build shopping list**
- [x] Shopping list: categories, manual extras, copy; **ingredient → meal labels** (`used_for` + recipe rehydrate)
- [x] Live n8n webhook supported via `N8N_WEBHOOK_URL` (workflow JSON in `n8n/workflows/`)
- [x] Runtime validation for all n8n payload variants and stable 400/401 errors
- [x] OpenAPI 3.0 contract + importable Postman collections/environments/examples
- [x] Newman contract, negative, schema, data-driven, and PostgREST smoke tests
- [x] Public example-only Postman mock + isolated daily cloud monitor
- [x] GitHub Actions Postman job with JUnit artifact

## In progress / next

Detailed, prioritized backlogs: [`docs/journal/`](journal/README.md) (refactor R-xx, features F-xx, n8n N-xx).

- [x] n8n workflow-as-code tooling (`n8n/`, `pnpm n8n …`) + agent journal
- [x] n8n stack + MeelPrep workflow versioned in `n8n/`; Supabase CLI project (local stack for agents)
- [x] Recipe quantities defined as per portion (`0004_per_portion_quantities.sql`)
- [x] Rebuild the n8n workflow to spec: webhook auth (N-03), job tracking by `job_id` (N-04), regenerate branch (N-05), shopping list (N-06: recipe cache, one-portion ingredients × portions, no duplicates, category order, manual items kept, `used_for`). N-06 goes live after the owner pushes its migration to the cloud, then publishes the workflow
- [ ] pgvector cache-hit in n8n (embed + search before LLM)
- [ ] Supabase Auth UI (RLS helper already supports `auth.uid()`)
- [ ] Roadmap 2026-12-11 ([`journal/06-roadmap.md`](journal/06-roadmap.md)): custom instructions (F-15 ✅) and meal variety (F-11 ✅, variety level slider F-16 ✅); Shopping and Favorites pages (F-12…F-14); calories research → display → daily target (S-01, F-10a/b). Business questions Q-09…Q-14 are open
- [ ] Weekly calendar, recipe instructions — out of scope for v1

## Architecture (summary)

```mermaid
sequenceDiagram
  participant User
  participant Next as Nextjs
  participant SB as Supabase
  participant N8N as n8nOrMock

  User->>Next: Portions, tags, optional favorites
  Next->>SB: Draft menu + menu_meals
  alt empty slots remain
    Next->>N8N: generate_menu
    N8N->>SB: display_name, status review
  else all slots filled
    User->>Next: Build shopping list
    Next->>N8N: generate_shopping
  end
  User->>Next: Approve or skip
  Next->>N8N: generate_shopping
  N8N->>SB: shopping_list_items + used_for
```

Two-phase AI: **names during review**, **ingredients after approve**.

## UX states

| Status | UI |
| --- | --- |
| `draft` | Plus grid, AI panel; may show Build shopping list when full |
| `generating` / meal `regenerating` | Disabled controls, pulse |
| `review` | Select, note, regenerate, approve |
| `approved` / `shopping` | Shopping panel; planning locked |

## Risks & gotchas

- Mock and n8n must write the **same columns** or the UI misleads.
- Dirty `display_name` must not reuse old `recipe_ingredients`.
- `revalidatePath("/")` without changing `?menu=` reloads the wrong menu.
- Favoriting without `0002` fails RLS on `recipes`.
- n8n PostgREST filters: separate `eq` conditions, not SQL strings.
- Free-text wishes (F-15) reach the LLM: pass them JSON-quoted as data with explicit precedence, never spliced in as prompt text.
- Variety (F-11) works against ingredient reuse (cheaper, less waste shopping). How hard to push is the F-16 level (user-controlled); the thrift trade-off is still Q-12. Changing the theme lists means bumping `VARIETY_THEMES_VERSION`, or old job requests stop being replayable.
- Service role never in client bundle.
- Cloud monitors target only the example mock; scheduled runs must never mutate live n8n/Supabase data.
- Postman shared assets contain no production webhook secret or service-role key.

## File map

See [`AGENTS.md`](../AGENTS.md) and [`docs/ai/README.md`](./ai/README.md).
