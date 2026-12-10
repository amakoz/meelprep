# Codebase map (for agents changing code)

_Verified against the working tree on 2026-12-10. If you move things, update this file._

## Request flow

```
Browser (PlannerApp.tsx, client)
  │  Server Actions only (never imports dal/repo)
  ▼
src/app/actions/menu.ts, shopping.ts      "use server"; try/catch → {ok,error}; revalidatePath("/") or redirect
  ▼
src/data/dal.ts                           orchestration: build webhook payload, createJob, set status, emitOrRecover
  ├─► src/data/repo.ts                    every read/write; each fn branches Supabase ⇄ memory-store
  └─► src/lib/n8n/client.ts emitN8nJob    URL contains /api/mock-n8n → in-process processN8nJob via after()
                                          else POST N8N_WEBHOOK_URL (+ x-webhook-secret), throws on !ok
src/lib/n8n/handlers.ts processN8nJob     MOCK processor = reference implementation of what n8n must write
src/app/api/mock-n8n/route.ts             HTTP face of the mock (auth + isN8nPayload validation) used by Postman
```

Import graph oddity: `repo.ts` and `memory-store.ts` import `lib/n8n/catalog.ts` (mock data). Mock-only write helpers (`upsertRecipeFromCatalog`, `ensureMealRecipeForShopping`, `fillGeneratedSlots`) live in `repo.ts`. See R-04.

## Files (size → role)

| File | Lines | Role / notable details |
| --- | ---: | --- |
| `src/app/page.tsx` | 15 | RSC, `dynamic="force-dynamic"`, reads `?menu=` → `getPlannerDTO` |
| `src/app/layout.tsx`, `globals.css` | 31/35 | CSS vars `--accent --card --line …` |
| `src/app/actions/menu.ts` | 128 | 11 actions. `startNewMenuAction` **must** `redirect('/?menu=id')`. `getPlannerSnapshot` is what the client polls |
| `src/app/actions/shopping.ts` | 28 | add/update manual items |
| `src/app/api/mock-n8n/route.ts` | 26 | secret default `"dev-webhook-secret"` when env unset; 401/400/200 `{ok:true}` |
| `src/proxy.ts` + `lib/supabase/update-session.ts` | 12/33 | Next 16 proxy session refresh |
| `src/data/dal.ts` | 220 | `startGenerateMenu`, `startRegenerateMeals`, `approveAndShop`, `emitOrRecover`, thin pass-throughs. Always uses `DEMO_USER_ID` |
| `src/data/repo.ts` | **1516** | ~50 fns, all dual-path (Supabase/memory). Refactor target R-02 |
| `src/data/memory-store.ts` | 209 | `globalThis.__meelprepStore`, seeded from catalog. Row types (`MenuRow`, `MenuMealRow` …) are defined here and used by repo |
| `src/lib/types.ts` | 107 | Domain + DTO types (`PlannerDTO`, `MenuMeal`, statuses, enums) |
| `src/lib/constants.ts` | 42 | `DEMO_USER_ID`, `MEAL_SLOTS`, `CATEGORY_ORDER`, labels, defaults (4 portions, 1/1/1) |
| `src/lib/menu-utils.ts` | 81 | `clampCount` (1–6), `isNameDirty`, `uniqueNames`, `isBoardFilled`, `isPlanningLocked` |
| `src/lib/n8n/contracts.ts` | 152 | Payload types + `isN8nPayload` runtime validator (hand-written) |
| `src/lib/n8n/client.ts` | 50 | `emitN8nJob`, no timeout/retry on fetch |
| `src/lib/n8n/handlers.ts` | 147 | Mock: 700 ms delay, catalog picks, aggregation `name|unit` × portions + `used_for` |
| `src/lib/n8n/catalog.ts` | 270 | `CATALOG_MEALS`, `pickCatalogMeals`, `findCatalogMeal` |
| `src/lib/supabase/server.ts` | 56 | `createServerSupabase` (**unused**), `createAdminSupabase`, `createWriteSupabase` (= admin if service key, else publishable) |
| `src/lib/supabase/client.ts` | 13 | Browser client for Realtime |
| `src/lib/supabase/database.types.ts` | ~370 | **Generated** by `pnpm db:types` from the local stack. Never edit by hand |
| `src/components/planner/PlannerApp.tsx` | 424 | All client state: data, selection, note, picker, error; 350 ms settings debounce; polling 900 ms + Realtime. While busy, polls `pollPlannerAction` → server `reconcileWaitingMenu` (R-05). Effect callbacks via `useEffectEvent` |
| `AiPanel.tsx` 138 · `DayBoard.tsx` 72 · `MealSlot.tsx` 136 · `FavoritesPicker.tsx` 128 · `ReviewBar.tsx` 60 · `ShoppingPanel.tsx` 152 · `HistoryPanel.tsx` 53 · `Icons.tsx` 91 | | Presentational. Callbacks wired in PlannerApp |

## repo.ts function inventory (grouped)

| Group | Functions |
| --- | --- |
| Mapping | `sb()` (new client per call), `toMenu`, `mapMeal`, `toShoppingItem` |
| Read model | `getDietTags`, `getFavorites`, `getActiveMenuRow`, `getMenuRow`, `listMenuHistory` (40 menus + meals + lists + item counts, 4 queries), `getMenuMeals`, `getMenuSnapshot` (**no user check**), `getShoppingList`, `usedForLookup`/`attachUsedFor` (rehydrate labels), `getPlannerDTO` |
| Menu lifecycle | `createDraftMenu`, `insertMealSlots`, `isBlankDraft`, `ensureDraftMenu`, `startNewMenu` (archive + new draft), `saveMenuSettings`, `resizeMenuSlots` (never deletes filled cells), `updateMenuRow`, `setMenuStatus`, `recoverWaitingMenu` |
| Meal cells | `updateMealRow`, `assignFavoriteToSlot`, `clearMealSlot`, `renameMeal` (dirty name → `recipe_id=null`, `source=manual`), `setMealsRegenerating`, `resetRegeneratingMeals` |
| Jobs | `createJob` (status queued, request jsonb), `setJobStatus` |
| Recipes (mock path) | `getRecipe`, `getRecipeByName` (case-insensitive), `upsertRecipeFromCatalog`, `ensureNamedRecipe`, `upsertIngredient` (lower-cased name), `replaceRecipeIngredients` (one insert per row), `fillGeneratedSlots`, `ensureMealRecipeForShopping` (catalog → cached → synthetic "1 pcs <meal name>"), `getRecipeIngredients` |
| Shopping | `markShoppingGenerating`, `setShoppingListStatus`, `upsertShoppingListForMenu`, `writeShoppingItems` (memory), `insertShoppingItems` (sort by `CATEGORY_ORDER`, then name; manual items appended), `addManualShoppingItem`, `updateShoppingItem` |
| Favorites | `toggleFavorite`, `toggleFavoriteForMeal` (creates a name-only recipe if needed), `favoriteIdSet` |

## Status machine (as implemented)

```
menus.status:  draft ──generate──► generating ──n8n──► review ──approve──► approved ─► shopping (app sets both immediately)
                  │                    ▲   └──timeout/error──► review|draft (recoverWaitingMenu)
                  └──all filled: "Build shopping list" → approve path (skips generate)
               review ──regenerate──► generating ──n8n──► review
menu_meals.status: empty → ready ; ready → regenerating (app) → ready (n8n) | reset on recovery
shopping_lists.status: generating (app, on approve) → ready (n8n)
generation_jobs.status: queued (app) → running → done | error (processor)
```

Note: `approveAndShop` sets `approved` (+`approved_at`) and then `shopping` **before** the webhook. `approved` is effectively transient.

## Data model essentials

- `menu_meals` unique `(menu_id, slot, position)`. `display_name` is canonical for UI and shopping.
- `recipes` unique on `lower(name)` **globally** (shared cache across users). `has_ingredients` flags cache readiness.
- `recipe_ingredients.quantity` is multiplied by `menus.portions` → semantically **per 1 portion** (some seed rows, e.g. 400 ml stock in lentil stew, look like whole-recipe amounts: Q-06).
- `shopping_lists.menu_id` unique (one list per menu). Items: `is_manual`, `sort_order`, `used_for text[]`.
- `generation_jobs.request` stores the full webhook payload (audit + replay possibility).
- RLS everywhere via `current_app_user_id()` (auth.uid → `app.demo_user_id` setting → demo uuid). Server code uses service role when present, so **RLS is bypassed on the server today**; user scoping is manual `.eq("user_id")` on menu queries only.
- Realtime publication: menus, menu_meals, shopping_lists, shopping_list_items, generation_jobs. The client subscribes to the first three, filtered by menu.

## Conventions to keep

- Server Action return shape `{ ok: true } | { ok: false, error }` for user-triggerable failures; void for fire-and-forget edits.
- Every repo function must keep the memory-store path working (UI runs without Supabase, and CI runs without Supabase).
- `import "server-only"` on dal/repo/n8n client/handlers.
- Tailwind 4 + CSS vars; rounded-3xl cards; compact sidebar.
- Contract change ⇒ `contracts.ts` + `isN8nPayload` + `postman/MeelPrep.openapi.yaml` + collection + `docs/ai/n8n.md` + n8n workflow, in the same change.
