# Open questions / needs a human

Answer inline (`**Answer (date):** …`) and move the item to "Resolved". Agents: don't guess these. Pick unblocked work.

## Open

Raised by the 2026-12-11 roadmap ([`06-roadmap.md`](06-roadmap.md)). Recommended defaults are in _italics_. Agents may plan with them but must not ship behaviour that depends on an unanswered question.

- **Q-11 Custom instructions scope.** Per menu only, or also saved household preferences applied to every generation ("never mushrooms")? Should regenerate inherit the menu's instructions? _Default: per menu in v1, regenerate inherits them, saved preferences later._ (2026-12-11: per-menu v1 shipped as F-15. Inheritance on regenerate is F-17 and waits for this answer.)
- **Q-12 Variety vs. thrift.** _Partly answered 2026-12-11 (owner): "add some slider or other UI solution to manage how classic or how crazy the food should be" → F-16 slider. Still open: the repeat window (7 days in F-11) and whether variety should trade off against reusing ingredients._ How soon may a meal repeat (days)? Should variety trade off against reusing ingredients (less waste, cheaper shopping)? _Default: no repeat within 7 days. Balanced level reuses ingredients where it can._ (2026-12-11: F-11 shipped with the 7-day window from the owner-approved F-11 plan, as one constant `VARIETY_AVOID_DAYS`. The thrift trade-off and the level setting stay with F-16 and wait for this answer. Live data for deciding: 10 F-11 menus had 0 Polish classics out of 30 dishes ([log](log/2026-12-11-F-11-live.md)).)
- **Q-14 Favorites depth.** Just list/remove/reuse, or editable recipes (own ingredients, notes, photo, source link)? _Default: list/remove/reuse plus a note._

## Resolved

- **Q-09 Audience.** Is MeelPrep a personal/family tool, or meant for other users (friends, public, paid)? Decides auth priority (F-04), GDPR handling of calorie/weight data, i18n (Polish only?) and whether LLM cost per user matters. _Default: personal/family tool, Polish only, no body-stat data._ **Answer (2026-12-11):** personal / family tool. Polish only, the demo user is fine for now, no body-stat data stored. F-04 Auth stays "later".
- **Q-10 Calories.** (a) Informational (show kcal) or a hard generation constraint? (b) Per person or per household? (c) Is ±10–15 % accuracy acceptable? (d) Macros (protein) too, or kcal only? _Default: informational first, one per-person target, kcal + protein, ±15 % OK._ **Answer (2026-12-11):** informational first (F-10a shows estimated kcal per meal/day), a target that steers generation later (F-10b). The target is for **one person** (= one portion). (c) and (d) take the defaults: ±15 % accepted, kcal + protein.
- **Q-13 Shopping across menus.** Menus are one day. Should `/shopping` merge several menus into one trip (e.g. Mon–Wed), or stay one list per menu until the weekly calendar (F-09)? _Default: one list per menu now. Merge comes with F-09._ **Answer (2026-12-11):** one list per menu. Merging several menus into one trip waits for the weekly calendar (F-09).
- **Q-01 Export n8n state.** **Answer (2026-12-10):** done by owner (export + API key). Agent kept only MeelPrep workflows (D-05) and wrote the gap analysis (02-n8n-layer.md, G-01…G-13).
- **Q-02 Which Supabase?** **Answer (2026-12-10):** cloud project MeelPrep `https://afjhnfulkjbfjltsptul.supabase.co`. Owner is open to a local DB/MCP. → D-04: cloud = production (owner pushes migrations), local CLI stack for agents (ports 554xx), read-only Supabase MCP for inspection.
- **Q-03 LLM provider + output language.** **Answer (2026-12-10):** keep what was used before → D-08 (Gemini, Polish output, `gemini-embedding-001` @1536 for embeddings).
- **Q-04 Env vars in `.env.example`.** **Answer (2026-12-10):** done by owner.
- **Q-05 n8n-mcp.** **Answer (2026-12-10):** yes → D-06 (installed locally, telemetry off).
- **Q-06 Quantity semantics.** **Answer (2026-12-10):** delegated: per portion → D-02, migration 0004 + catalog fix.
- **Q-07 Agent working rules.** **Answer (2026-12-10):** branch + PR per item into `develop`, `main` owner-only (D-01). Agents may add dependencies and manage Docker (D-07).
- **Q-08 Version the n8n stack.** **Answer (2026-12-10):** yes, plus "best possible architecture", without agent config or secrets → D-03, D-05. Stack moved to `n8n/stack/`.
