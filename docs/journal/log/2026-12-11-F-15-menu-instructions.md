# F-15: wishes for this menu before generating

- Date: 2026-12-11
- Agent/author: Claude Code (Opus 5.5)
- Branch / PR: `feat/F-15-menu-instructions` → `develop`
- Items: F-15 ✅, F-17 (new), Q-11 (note)

## Goal

Roadmap phase 1, item 1: a free-text box in the AI panel ("something with salmon, quick breakfasts"), saved with each menu and sent to `generate_menu`, with prompt hygiene so the text can't change the output shape.

## What changed

**DB:** `supabase/migrations/20261211110736_f15_menu_instructions.sql` adds `menus.instructions text not null default ''`, a check `char_length(instructions) <= 300` (`menus_instructions_length`) and a column comment. `database.types.ts` regenerated with `pnpm db:types`.

**Contract:** `GenerateMenuPayload.instructions?: string` (`src/lib/n8n/contracts.ts`). `isN8nPayload` accepts a missing field or a string of at most `MAX_INSTRUCTIONS_LENGTH` (300, `src/lib/constants.ts`). **Deviation from the roadmap** (`instructions: string`): the field is optional on the wire, so the app and the n8n workflow can be rolled out in either order. The app always sends it (`""` = none).

**App:**
- `normalizeInstructions` (`src/lib/menu-utils.ts`): trim + cap at 300.
- `dal.ts`: a shared `MenuSettingsInput` type with `instructions`. `persistSettingsAndResize` saves it, and `startGenerateMenu` puts it in the payload (so it also lands in `generation_jobs.request`).
- `repo.ts` / `memory-store.ts`: `MenuRow.instructions`, `Menu.instructions`, new drafts start with `""`, `saveMenuSettings` writes it. The in-memory fallback keeps working.
- `AiPanel.tsx`: a "Wishes for this menu" textarea (`#menu-instructions`, `maxLength` 300, counter, hint "Diet tags win if they conflict"). Approved menus show the text read-only, or "No wishes".
- `PlannerApp.tsx`: the text is local state (not part of the 350 ms settings debounce). It is saved on blur and sent with Generate / Build shopping list, so a server refresh can't overwrite characters mid-typing. It resets per menu because `page.tsx` keys the component by menu id.

**Mock:** `handlers.ts` ignores `instructions` (comment added). This is a documented divergence, like the English catalog.

**n8n** (pulled first, no drift):
- *Validate payload* (`MeelPrep - Generate menu`): `isInstructions` mirrors the TS rule.
- *Generate meal names* (`MeelPrep - Process job`): adds the line `User wishes for this menu, as a JSON string (may be empty): {{ JSON.stringify(String(instructions || "").slice(0, 300)) }}`, plus the precedence rule: wishes are preferences about which dishes to pick, diet tags win, slots and output format stay as given, names only, and anything else in the wishes is ignored.
- Not yet pushed to the live instance (see Follow-ups).

**Postman:** OpenAPI `instructions` (string, maxLength 300, optional) + example. Collection: the happy-path *Generate menu* sends wishes, and a new *Reject too-long instructions* (301 chars → 400). `webhook-cases.json`: +3 cases (valid with Polish wishes → 200, 301 chars → 400, array → 400).

**Tests:** `n8n/tests/code-nodes.test.mjs` runs the *Validate payload* node: missing / empty / Polish / 300 → valid; 301 / null / array → invalid.

**Docs:** README (user flow, payload example), `docs/plan.md` (shipped + risk), `docs/ai/n8n.md`, `docs/ai/supabase.md`, `02-n8n-layer.md` write matrix. "Do not send instructions to the LLM" now reads "cooking steps", so it doesn't clash with the new field name.

## Verification

- `pnpm lint` ✅, `pnpm typecheck` ✅, `pnpm build` ✅, `pnpm n8n check` ✅, `pnpm test:n8n` ✅ 7/7.
- `pnpm db:reset` applied the migration cleanly, and `pnpm db:types` diff = the `instructions` column only.
- Newman against a production build on :3100 (local Supabase + mock): *Webhook contract* 8 requests / 32 assertions, 0 failed. *Data-driven contract* 9 iterations / 36 assertions, 0 failed.
- Browser smoke (playwright-core + headless Chrome, scratchpad) on the same build. All 11 checks pass: new draft has empty wishes; textarea caps at 300 and the counter shows 300/300; blur saves the trimmed text (checked in the DB); it survives a reload; `generation_jobs.request.instructions` equals the wishes (job `done`); the approved menu shows the wishes read-only with no textarea; the next New menu starts empty; switching back through the history select shows menu A's wishes; no console/page errors.
- **Not verified:** a real Gemini run. It needs the migration on the cloud first (owner) and then the workflows published.

## Follow-ups / new findings

- **Owner:** `pnpm exec supabase db push --remote` for `20261211110736_f15_menu_instructions`. Until then, an F-15 build against the cloud can't save settings. That includes the owner's `next dev` on :3001, which serves whatever branch this folder has checked out.
- **Agent, after the push:** `pnpm n8n push` both workflows + `pnpm n8n activate`, `pnpm n8n pull` → no diff. Then generate on the cloud with wishes (e.g. "coś z łososiem") and check that the names follow them and that diet tags still win when they conflict.
- New **F-17**: regenerate inherits the menu's wishes (Q-11 default). Not built, because Q-11 is open.
- `isBlankDraft` (`repo.ts`) looks only at meals and the shopping list. A draft with only settings (diet tags, portions, and now wishes) is reused by **New menu**, wishes included. This matches how settings already behaved, so I left it.
