# n8n integration

Source of truth for payloads: [`src/lib/n8n/contracts.ts`](../../src/lib/n8n/contracts.ts).

## Endpoint

- **Method:** POST
- **Body:** JSON with required `action`, `job_id`, `menu_id`, `user_id`
- **Header:** `x-webhook-secret` = `N8N_WEBHOOK_SECRET` (app). Live n8n compares it with `MEELPREP_WEBHOOK_SECRET` in `n8n/stack/.env`. The two values must be equal, and n8n rejects everything when its value is unset
- **Response:** respond `200 {"ok":true}` **immediately** (Webhook node: respond immediately / Respond to Webhook right after validation), then do the work asynchronously. The Postman contract asserts < 2 s. Progress is tracked through `generation_jobs` (`running` → `done` | `error`, matched by `id = job_id`). The UI waits while the job is alive. Update the job row as work progresses: a job without updates for `JOB_STALE_MS` (2 min) is failed and the menu recovered. Before writing results, check the job is still `running` (late-write guard, N-04).
- **Validation:** the local route validates the complete action-specific union at runtime. Malformed JSON, unknown actions, invalid slots, non-positive portions, and missing fields return `400`; a wrong secret returns `401`.

The portable OpenAPI/Postman copy is in [`postman/`](../../postman/README.md).
Keep it synchronized with [`contracts.ts`](../../src/lib/n8n/contracts.ts).

## Actions

### `generate_menu`

Fills **empty** slots with display names only.

```json
{
  "job_id": "uuid",
  "menu_id": "uuid",
  "user_id": "uuid",
  "action": "generate_menu",
  "portions": 4,
  "diet_tags": ["vegetarian"],
  "instructions": "Quick breakfast, something with lentils",
  "variety": {
    "seed": 2718281828, "level": 2, "themes_version": 2, "season": "winter",
    "avoid_names": ["Jajecznica na maśle ze szczypiorkiem"],
    "inspiration": [{ "slot": "dinner", "position": 0, "themes": ["main protein: chickpeas", "cuisine: Indian"] }]
  },
  "filled": [
    { "slot": "breakfast", "position": 0, "name": "Overnight oats", "recipe_id": "…" }
  ],
  "empty": [{ "slot": "dinner", "position": 0 }]
}
```

`instructions` (F-15): the user's wishes for this menu, optional, a string of at most 300 characters (missing or `""` = none). The app stores it as `menus.instructions` and always sends it. In the prompt it goes in **JSON-quoted, as data**, with explicit precedence: diet tags and the output format win, and the model returns names only. The mock ignores it (no LLM).

`variety` (F-11): optional on the wire, the app always sends it. Built in `src/lib/variety.ts` (`buildVarietyHints`), stored in `generation_jobs.request`.

| Field | What | Bounds |
| --- | --- | --- |
| `seed` | random uint32 per run. The app draws the themes with `mulberry32(seed)`. n8n *Pick unique names* picks with `mulberry32(seed ^ 0x9e3779b9)` | 0…2³²−1 |
| `level` | F-16, optional: 0 Classic, 1 Mostly classic, 2 Balanced, 3 Adventurous, 4 Wild (`menus.variety_level`). Cuisine weights [Polish, European, far]: 0 → 100/0/0, 1 → 70/30/0, 2 → 45/30/25, 3 → 15/40/45, 4 → 0/25/75. Levels 0–1 skip "bold" themes (tofu, hummus); level 4 adds a third "twist" theme per slot. The prompt gets a matching style line ("Keep every candidate within this level"); missing → "not set" | integer 0…4 |
| `themes_version` | version of the theme lists (2 since F-16). Bump `VARIETY_THEMES_VERSION` when they change | ≥ 1 |
| `season` | `winter` / `spring` / `summer` / `autumn` (Poland, from the app's clock) | enum |
| `avoid_names` | display names on the user's menus created in the last 7 days, newest first, without this menu, empty slots and favorites | ≤ 40 × 120 chars |
| `inspiration` | per empty slot, 2 themes: breakfast = base + style, dinner = protein + cuisine or method, supper = format + cuisine. Themes that clash with diet tags are left out, and a pool isn't repeated within a run | ≤ 3 × 80 chars per slot |

Prompt: Gemini gets the avoid list (do not suggest these or another version of the same core dish), the season and the themes (base most candidates on them; diet tags and wishes win), and returns **5** candidates per slot in no particular order. *Pick unique names* picks at random among unused candidates in tiers: (1) name not in `avoid_names` and dish family (name up to the first preposition, ≤ 3 words, e.g. "jajecznica", "kotlet schabowy") not recent and not already on the menu, (2) name not in `avoid_names`, (3) any unused. A job never fails just because everything was recent. Without `variety` it picks with `Math.random()`.

Mock: skips `avoid_names` while anything else is left and picks with the seed. Themes, season and level are ignored (no LLM).

Measure: `pnpm variety:report rows.json [--last 10]` (`scripts/variety-report.mjs`, the SQL to export rows is in its header). Exit code 1 = target missed.

**Writes:** update `menu_meals` for each empty slot (`display_name`, `source=generated`, `status=ready`); set `menus.status=review`; set `generation_jobs.status=done`.

**Do not:** send cooking steps or ingredient lists to the LLM for this action.

### `regenerate_meals`

Replace selected meals; optional natural-language `note`.

```json
{
  "action": "regenerate_meals",
  "menu_id": "uuid",
  "user_id": "uuid",
  "job_id": "uuid",
  "note": "no broccoli, more protein",
  "diet_tags": ["vegetarian"],
  "keep_names": ["Overnight oats"],
  "replace": [
    {
      "menu_meal_id": "uuid",
      "slot": "dinner",
      "position": 0,
      "current_name": "Broccoli pasta"
    }
  ]
}
```

### `generate_shopping`

Runs after approve or skip-to-shop.

```json
{
  "action": "generate_shopping",
  "menu_id": "uuid",
  "user_id": "uuid",
  "job_id": "uuid",
  "portions": 4,
  "meals": [
    {
      "menu_meal_id": "uuid",
      "recipe_id": "uuid-or-null",
      "display_name": "Greek salad",
      "slot": "supper"
    }
  ]
}
```

**How n8n does it (N-06):** two Postgres functions from migration [`20261210134710_n06_shopping_rpcs.sql`](../../supabase/migrations/20261210134710_n06_shopping_rpcs.sql), called over PostgREST (`POST /rest/v1/rpc/…`, HTTP Request node with the `Supabase account` credential; service role only).

1. `mp_shopping_plan(p_meals)` → `{meals, misses}`. A meal is a **cache hit** when a recipe with stored ingredients has the same name (case/space-insensitive). The linked `recipe_id` wins, otherwise any recipe of that name (generated meals have `recipe_id=null` since N-05). A linked recipe with another name (renamed, "dirty") is never reused.
2. Only the misses go to Gemini: ingredients for **one portion** (D-02), `{name, quantity, unit ∈ g|ml|pcs, category}`, Polish names. No misses → no LLM call.
3. `mp_write_shopping_list(p_job_id, p_meals)` writes everything in **one transaction**, only while the job is `running` (row lock; otherwise `{written:false}` and nothing changes):
   - per miss: recipe upserted by `lower(name)`, `ingredients` upserted by lower-cased name, `recipe_ingredients` replaced, `has_ingredients=true`. A recipe that got ingredients meanwhile is kept.
   - `menu_meals.recipe_id` linked (`source=empty` → `manual`, mock parity).
   - `shopping_lists` upserted `status=ready`; **non-manual items deleted**, aggregated items inserted: key `ingredient | unit`, `quantity = Σ per-portion × menus.portions`, `used_for` = meal names, `sort_order` by category (produce, dairy, meat, bakery, pantry, frozen, spices, other) then name.
   - manual items renumbered after them, keeping their order.
   - `menus.status=shopping` (only from `approved`/`shopping`).

The mock (`handlers.ts` → `repo.ts`) writes the same rows in TypeScript.

## `used_for` on shopping items

Migration [`0003_shopping_used_for.sql`](../../supabase/migrations/0003_shopping_used_for.sql) adds:

```sql
used_for text[] not null default '{}'
```

When inserting aggregated rows, set meal names that contributed each ingredient:

```json
{
  "name": "lemon",
  "quantity": 2,
  "unit": "pcs",
  "category": "produce",
  "used_for": ["Greek salad", "Roast chicken"]
}
```

In the Supabase node, map as a **Postgres text array**, not a comma-separated string.

If n8n omits `used_for`, the app still tries to **rehydrate** labels from `recipe_ingredients` + menu meals when loading the list (`attachUsedFor` in `repo.ts`). Explicit writes from n8n are preferred.

## n8n ↔ Supabase tips

- Filters: use PostgREST style — separate conditions (`menu_id=eq.<uuid>`, `slot=eq.dinner`), not SQL fragments.
- After Split/Code nodes, reference webhook body with `$('Webhook').first().json.body.menu_id`.
- Do not send `recipe_id` as the string `"null"`; omit the field when null.
- Stringify objects in LLM prompts (`JSON.stringify`); raw objects become `[object Object]`.

## Local mock

- Route: [`src/app/api/mock-n8n/route.ts`](../../src/app/api/mock-n8n/route.ts)
- Handler: [`src/lib/n8n/handlers.ts`](../../src/lib/n8n/handlers.ts)
- Uses `CATALOG_MEALS` for names and ingredients; implements all three actions including `used_for` aggregation.

## Future: vector cache

Schema has `embedding vector(1536)` on `recipes` and `ingredients` with HNSW indexes. Intended flow in n8n:

1. Embed query from slot + diet tags + exclude list.
2. Search `recipes` above similarity threshold.
3. LLM only on cache miss; write embedding on insert.

Not implemented in the mock.
