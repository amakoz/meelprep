# n8n layer — state, spec and plan

How-to (tooling, setup, agent loop): [`n8n/README.md`](../../n8n/README.md). This file is the **spec** and the **status**.

## Status (2026-12-10, after export)

- Versioned: `n8n/workflows/meelprep-generate-menu.json` (**MeelPrep - Generate menu**, id `ks7rgVxJBZVfPQmA`, active). The 5 other workflows on the instance ("My workflow …", "referencing other nodes") are n8n learning experiments, **not versioned** (D-05).
- Stack: `n8n/stack/compose.yml` (n8n 2.36.7, project name pinned to `n8n` so volume `n8n_n8n-data` is reused). `pnpm n8n:up|down|logs`.
- Agent access: public API (`pnpm n8n …`, key in `.env.local`) ✅ verified with `status`. `n8n-mcp` 2.106.0 via `n8n/scripts/mcp.mjs` (telemetry disabled) ✅ 29 tools.
- Credentials in use (see `n8n/credentials.manifest.json`): `Supabase account` (supabaseApi), `Google Gemini(PaLM) Api account` (googlePalmApi).
- LLM today: **Google Gemini** (`gemini-3-flash-preview` for names and, since N-04, for products: `gemini-3.1-flash-lite` answered 503 on every attempt during N-04 testing). Output language: **Polish** (prompts say "Return should be PL language"). Settled by D-08 (keep Gemini + Polish).

## Current workflows (since N-04, 2026-12-10)

Two versioned workflows. The parent owns the HTTP contract and the job lifecycle. The child owns the action logic.

Webhook path `d20355ba-61ae-44da-bdec-22c0bee6a605` → app uses `N8N_WEBHOOK_URL=http://localhost:5678/webhook/d20355ba-61ae-44da-bdec-22c0bee6a605`.

**MeelPrep - Generate menu** (`ks7rgVxJBZVfPQmA`, `n8n/workflows/meelprep-generate-menu.json`)
```
Webhook (POST, responseMode=responseNode)
 └─ Check webhook secret (IF: $env.MEELPREP_WEBHOOK_SECRET non-empty AND = header) ─false─► Respond 401 {"error":"Unauthorized"}
     └─ Validate payload (Code, mirrors isN8nPayload) ─► Payload valid? ─false─► Respond 400 {"error":"Invalid payload"}
         └─ Respond 200 {"ok":true}
             └─ Mark job running (generation_jobs WHERE id=job_id → status=running; returns the row incl. request)
                 │   unknown job_id → 0 rows → nothing else runs (no LLM call)
                 └─ Run job (Execute Workflow → MeelPrep - Process job, wait, onError=continueErrorOutput)
                     ├─ success ─► Mark job done   (WHERE id=job_id AND status=running)
                     └─ error   ─► Mark job failed (WHERE id=job_id AND status=running; error="Generation failed: <msg>")
```

**MeelPrep - Process job** (`2EWEFXQcOgW2uQxg`, `n8n/workflows/meelprep-process-job.json`, must be **active/published** before the parent can be published)
```
Job input (Execute Workflow Trigger, passthrough: the generation_jobs row; request = N8nPayload)
 └─ Switch on request.action (fallback output on)
     ├─ generate_menu ─► Generate meal names (Gemini, 5 candidates per slot (F-11), retry 3×; F-15 wishes as a quoted JSON string, below diet tags + format; F-11 avoid list, season, themes; F-16 style level line)
     │                  ─► Menu guard: load job ─► still running? ─no─► Job no longer running (no-op)
     │                  ─► Pick unique names (Code, F-11: seeded random pick, avoid tiers) ─► Update empty meals (menu_id+slot+position AND source=empty;
     │                     display_name, source=generated, status=ready, regenerate_note=null, recipe_id=null) ─► Menu reviewing
     ├─ regenerate_meals ─► Regenerate meal names (Gemini: note, diet tags, exclude keep_names + current names; 3 candidates)
     │                     ─► Regenerate guard ─► Pick regenerated names (Code, by menu_meal_id)
     │                     ─► Update regenerated meals (id AND status=regenerating; same fields) ─► Menu reviewing (regenerate)
     ├─ generate_shopping ─► Plan shopping (RPC mp_shopping_plan → {meals, misses})
     │                     ─► Any misses? ─yes─► Generate ingredients (Gemini, ONE portion, misses only, retry 3×) ┐
     │                                    └─no──────────────────────────────────────────────────────────────────┴─►
     │                        Build shopping write (Code: parse, map by menu_meal_id, normalize, throw if a meal got none)
     │                        ─► Write shopping list (RPC mp_write_shopping_list: one transaction incl. late-write guard)
     │                        ─► Shopping written? ─yes─► Shopping list written │ ─no─► Job no longer running
     └─ fallback ─► No route yet (no-op; unreachable while the front door validates actions)
```
_Since N-06 (2026-12-10). Live since 2026-12-11: migration on cloud, child workflow published._
Every successful child run ends on a node with ≥1 item, so `Mark job done` always runs. Don't use `alwaysOutputData` on `Run job`: it emits `{}` on success next to the error item, and done would win (found in testing).

### Gap analysis vs. spec (N-02)

| # | Gap | Severity | Consequence | Fix item |
| --- | --- | --- | --- | --- |
| G-01 | ✅ _N-05_. **No `regenerate_meals` branch** in the Switch | 🔴 bug | Regenerate in the UI never completes; after 10 s the app "recovers" and the meals stay unchanged. _Re-checked 2026-12-10 (owner remembered it working): the Switch has exactly 2 rules (`generate_menu`, `generate_shopping`) and no fallback output, re-pulled from the live instance with no drift. The instance keeps no execution history, so older behavior can't be confirmed. It may have worked with the mock or an earlier version._ | N-05 |
| G-02 | ✅ _N-04_. Job status nodes filter **`menu_id`**, not `id = job_id` ("Generation running", "Generation done") | 🔴 bug | Every job of that menu (old `done`/`error` ones too) is flipped to running/done. Audit trail corrupted | N-04 |
| G-03 | ✅ _N-04_. "Generation running" returns *all* job rows of the menu → the Gemini node runs **once per row**, and its prompt reads `$json.request` of an arbitrary (possibly **old**) job | 🔴 bug | N LLM calls per click (cost), and names may target stale `empty` slots | N-04, N-05 |
| G-04 | ✅ _Fixed by N-03_. Webhook **unauthenticated** (no `x-webhook-secret` check), **no payload validation**, `responseMode=lastNode` | 🟠 contract | Anyone on the network can trigger writes. Postman contract fails (400/401 bodies, < 2 s) | N-03 |
| G-05 | ✅ _N-06_. Shopping **never deletes old non-manual items** before inserting | 🔴 bug | Re-approving or regenerating a shopping list duplicates every item | N-06 |
| G-06 | ✅ _N-06_. `sort_order = $runIndex` → always 0. No category ordering | 🟡 | Order depends on insertion. Manual items not renumbered | N-06 |
| G-07 | ✅ _N-06_. `shopping_list_id = $('Merge').all()[1].json.id` depends on Merge input order | 🟡 fragile | Breaks silently if inputs swap or the list doesn't exist yet | N-06 |
| G-08 | ✅ _N-06_. No recipe cache: never reads/writes `recipes` / `recipe_ingredients`, never sets `menu_meals.recipe_id`. Ignores `meals[].recipe_id` | 🟡 spec | Favorites never get ingredients. Every shopping run pays for an LLM call. Diverges from the mock | N-06, F-03 |
| G-09 | ✅ _N-05_. "Update empty meals" doesn't guard `source='empty'` and doesn't clear `regenerate_note` | 🟡 | A slot filled by the user mid-run could be overwritten (rule 4 in AGENTS.md) | N-05 |
| G-10 | ✅ _N-04_ (error output → job error; Gemini retry 3×). No error path: no Error Trigger / `settings.errorWorkflow`; LLM output parsed with bare `JSON.parse(parts[0].text)` | 🟠 | Malformed LLM JSON → job stuck `running` until the UI's 10 s recovery; job never marked `error` | N-04 |
| G-11 | ✅ _N-04_. Status/done nodes run once **per item** (Menu reviewing, Shopping list ready, Generation done1) | ⚪ waste | Redundant DB writes. Use "Execute Once" | N-04 |
| G-12 | Names/ingredients generated in **Polish**; the mock catalog is English | ⚪ product | Intended (D-08). Ingredient dedupe and `used_for` must use the same language as `display_name` | D-08 |
| G-13 | `menus.status='shopping'` not set by n8n (the app sets it before the webhook) | ⚪ ok | Matches current app behavior (see R-14) | — |

Verdict: **rebuild rather than patch.** Front door + job lifecycle + three action sub-flows, with the spec below as the acceptance criteria. Keep the existing webhook path so `N8N_WEBHOOK_URL` doesn't change, and keep the credentials (`Supabase account`, Gemini, or the Q-03 choice).

## Spec: the write matrix (must equal the mock)

Reference code: `src/lib/n8n/handlers.ts` + the `src/data/repo.ts` helpers it calls. "App" columns are written by Next.js **before** the webhook. n8n must not redo them.

### Front door (all actions)

1. Auth `x-webhook-secret` → `401 {"error":"Unauthorized"}`.
2. Validate like `isN8nPayload` → `400 {"error":"Invalid payload"}`: base ids non-empty strings, slots ∈ breakfast/dinner/supper, positions int ≥ 0, portions int > 0, arrays well-typed, `recipe_id` string or null.
3. Respond `200 {"ok":true}` within 2 s (Postman asserts `< 2000 ms`, exact body, JSON content type). Then continue asynchronously.
4. `generation_jobs` where `id = job_id`: `status='running'`.
5. Unknown `menu_id`/`job_id` (Postman sends random uuids) must not crash into a retry loop. Updates that touch 0 rows are fine.

### generate_menu

| Table | App (before) | n8n writes |
| --- | --- | --- |
| `menus` | settings + `instructions` (F-15) saved, slots resized, `status='generating'` | `status='review'` |
| `generation_jobs` | row `queued`, `request`=payload | `running` → `done` |
| `menu_meals` (each `empty[]` slot, matched by `menu_id`+`slot`+`position`, **only if still `source='empty'`**) | — | `display_name`, `source='generated'`, `status='ready'`, `regenerate_note=null`, `recipe_id` (see below) |

- Names must be unique across the menu: exclude `filled[].name` and names already generated in this run.
- Respect `diet_tags`. **Do not** send ingredients or cooking steps to the LLM (names only, JSON output).
- `instructions` (F-15, optional, ≤ 300 chars): user wishes, passed JSON-quoted as data. Diet tags and the output format win. The mock reads nothing from it (documented divergence: no LLM).
- `variety` (F-11, optional): no new columns. n8n and the mock both skip `avoid_names` while they can and pick randomly with `seed`. Only n8n uses `inspiration`, `season` and `level` (F-16) (prompt). `menus.variety_level` is written by the app only. Details: `docs/ai/n8n.md`.
- `recipe_id`: the mock links a catalog recipe with ingredients. For n8n, either look up `recipes` by `lower(name)` and link it, or leave it `null` (shopping then generates ingredients). Don't send the string `"null"`.

### regenerate_meals

| Table | App (before) | n8n writes |
| --- | --- | --- |
| `menu_meals` (each `replace[].menu_meal_id`) | `status='regenerating'` | `display_name`, `source='generated'`, `status='ready'`, `regenerate_note=null`, `recipe_id` (as above) |
| `menus` | `status='generating'` | `status='review'` |
| `generation_jobs` | `queued` | `running` → `done` |

- Exclude `keep_names` and each `current_name`. Apply `note` (e.g. "no broccoli, more protein"). Respect `diet_tags`.

### generate_shopping

| Table | App (before) | n8n writes |
| --- | --- | --- |
| `menus` | `status='approved'`, `approved_at`, then `status='shopping'` | `status='shopping'` (idempotent) |
| `shopping_lists` (unique `menu_id`) | upsert `status='generating'` | `status='ready'` |
| `generation_jobs` | `queued` | `running` → `done` |
| `recipes` / `ingredients` / `recipe_ingredients` | — | per meal, see below |
| `menu_meals` | — | `recipe_id` when a recipe was created/linked (and `source='manual'` if it was `empty`) |
| `shopping_list_items` | — | delete `is_manual=false`; insert aggregated rows; renumber manual rows after them |

Per meal (`meals[]`, name = `display_name`):

1. **Cache hit** if `recipe_id` is set, `recipes.has_ingredients = true`, and `lower(trim(recipes.name)) = lower(trim(display_name))`. Use its `recipe_ingredients`. _N-06 also counts any recipe of that name with ingredients as a hit (generated meals have `recipe_id=null` since N-05; the mock reuses by name too)._
2. **Otherwise** (miss or dirty rename) generate ingredients for **one portion**: `{name, quantity, unit, category}` with category ∈ produce/dairy/meat/bakery/pantry/frozen/spices/other. Upsert the `recipes` row by `lower(name)` (`has_ingredients=true`). Upsert `ingredients` by lower-cased `name`. Replace that recipe's `recipe_ingredients`. Link `menu_meals.recipe_id`.
3. Aggregate across meals by key `ingredient name | unit`: `quantity = Σ(per-portion qty × portions)`. `used_for` = unique meal display names (Postgres `text[]`, not a CSV string). Keep `ingredient_id`.
4. `sort_order`: sort by `CATEGORY_ORDER` (produce, dairy, meat, bakery, pantry, frozen, spices, other), then name → 0..n-1. Manual items get n, n+1, …

### Error path (any action)

- n8n sets `generation_jobs.status='error'`, `error='Generation failed: <message>'`, **only while the job is `running`**. It does **not** restore the menu.
- Restore is owned by the app (D-10): `reconcileWaitingMenu` sees the job `error` at the next poll and runs `recoverWaitingMenu` (regenerating meals → ready/empty, list generating → ready, menu → shopping/review/draft). One implementation, mock and n8n alike.
- Late-write guard: re-read the job right before writing results. Write nothing unless it's still `running` (the app may have failed it as stale).

## Known conflicts and risks

| Id | Issue | Impact |
| --- | --- | --- |
| N-R1 | `docs/ai/n8n.md` and README say "Respond when last node finishes". The Postman contract needs `{ok:true}` in < 2 s | ✅ Resolved by N-03: Respond-to-Webhook nodes answer before processing; docs fixed |
| N-R2 | UI gives up after **10 s** (`JOB_TIMEOUT_MS`) and calls `recoverWaitingMenu`. Real LLM runs can exceed that, so the UI resets the menu while n8n is still writing and later writes land on a "recovered" menu | ✅ Mitigated by R-05 (2026-12-10): job-aware waiting with a 2 min stale limit. Remaining: a job that outlives the stale limit still writes late (observed with the mock) → N-04 must re-check `generation_jobs.status = 'running'` before writing results |
| N-R3 | Service-role key lives in an n8n credential and has full DB access | Acceptable for local. Long term, write through RPC functions (R-06) |
| N-R4 | `recipes` name uniqueness is global. LLM name variants ("Greek Salad" vs "Greek salad") are handled by `lower()`, but "Greek salad with feta" creates a new recipe | Embedding cache (F-03) |
| N-R5 | n8n in Docker can't reach `localhost` services on the host | Use `host.docker.internal`. The cloud Supabase URL works as-is |
| N-R7 | n8n parses the request body **before** any workflow node runs. Unparseable JSON gets n8n's own `422 {"code":422,"message":"Failed to parse request body",…}`, not the contract's `400` | Platform behavior, not fixable in the workflow. The app always sends `JSON.stringify` output, so it can't happen from the app. Postman's malformed-JSON test accepts it when run with `--env-var webhookTarget=n8n` |
| N-R8 | Code nodes run in the external task runner. After an idle shutdown, the first Code node costs ~1.5–2 s, close to the < 2 s contract (the front door validates in a Code node) | `N8N_RUNNERS_AUTO_SHUTDOWN_TIMEOUT: '0'` in `compose.yml` keeps the runner warm (measured 50–150 ms after 40 s idle). Only the first request after a stack start is ~1.4 s |
| N-R6 | The live workflow writes to the **cloud** Supabase (the only database with real data) | Test destructive changes against a local stack first: point a second Supabase credential at `http://host.docker.internal:55421` (D-04) |

## Plan (n8n track)

- [x] **N-01** Export current state into the repo: done 2026-12-10 (human export, API key set; see log 2026-12-10-foundation).
- [x] **N-02** Gap analysis: see table above (G-01…G-13).
- [x] **N-03** (fixes G-04) Front door to spec: header auth, validation branch with the exact 400/401 bodies, immediate `{ok:true}`. Postman suite green against n8n (`n8n/README.md` → Testing). _Done 2026-12-10 ([log](log/2026-12-10-N-03-front-door.md)), D-09._
- [x] **N-04** (fixes G-02, G-03, G-10, G-11) _Done 2026-12-10 ([log](log/2026-12-10-N-04-job-lifecycle.md)), D-10._ Job lifecycle by `job_id` + Error Trigger workflow (running/done/error + recovery writes). Also: skip result writes when the job is no longer `running` (late-write guard, see N-R2). Keep the mock's `processN8nJob` in parity.
- [x] **N-05** (fixes G-01, G-09) _Done 2026-12-10 ([log](log/2026-12-10-N-05-menu-names.md))._ generate_menu / regenerate_meals with LLM (names only, JSON output, dedupe, diet tags, note).
- [x] **N-06** (fixes G-05…G-08) generate_shopping: cache-hit vs miss, per-portion ingredients, aggregation, `used_for`, sort order, manual items preserved. _Done 2026-12-10 ([log](log/2026-12-10-N-06-shopping.md)), D-11. Writes through two Postgres RPCs. Live publish waits for the owner's cloud `db push`._
- [ ] **N-07** Parity test: same payload through mock and n8n → compare table rows (script or Postman Supabase folder).
- [ ] **N-08** Optional: split into sub-workflows per action (Execute Workflow node) to keep each JSON file reviewable. _Partly done by N-04: parent (contract + lifecycle) / child (actions). A per-action split is still open._
- [x] **N-11** `pnpm n8n status` shows draft vs published per MeelPrep workflow (n8n 2.x runs only the published version). _Done 2026-12-11 ([log](log/2026-12-11-N-11-n8n-status.md))._
- [ ] **N-10** `pnpm n8n test-copy`: deploy throwaway copies of the MeelPrep workflows wired to the "Supabase local (dev)" credential and their own webhook path (sub-workflow ids remapped, child published first), plus `--delete`. N-03/N-04 did this with ad-hoc scripts (see their logs).
- [x] **N-09** `n8n-mcp` installed for agents (local MCP registration, launcher `n8n/scripts/mcp.mjs`, telemetry off).
