# Open questions / needs a human

Answer inline (`**Answer (date):** …`) and move the item to "Resolved". Agents: don't guess these. Pick unblocked work.

## Open

- **Q-03 LLM provider(s) for n8n (blocks F-01…F-03, N-05, N-06 model choice).** Today: Google Gemini (`gemini-3-flash-preview` names, `gemini-3.1-flash-lite` products), output in Polish. Options:
  - **A. Stay on Gemini** (generation + `gemini-embedding-001` at 1536 dims). No new account, the credential already exists, and the current schema fits. Preview models can change under you.
  - **B. Claude for generation** (`claude-haiku-5-5` $0.10/$0.50 per MTok for names/ingredients, or `claude-sonnet-5-5` $2/$10 if quality needs it) + a separate embeddings provider: Anthropic has no embeddings API. Strong structured JSON output (`output_config.format`), good Polish. Needs an Anthropic API key (n8n has an Anthropic credential and chat model node).
  - **C. OpenAI** for both (`text-embedding-3-small` = 1536 dims, matches the schema).
  - Embeddings constraint: `vector(1536)` + HNSW. pgvector HNSW indexes at most 2000 dims for `vector`, so a 3072-dim model needs a migration (`halfvec` or dimension reduction). Voyage (Anthropic's recommended partner) defaults to 1024 → migration.
  - Agent recommendation: **decide on the generation model after N-03…N-06 are rebuilt**. They are provider-agnostic (prompts + JSON schema), and a small eval (20 menus) can compare Gemini Flash vs Claude Haiku 5.5 on name quality, Polish, JSON validity and cost. Keep embeddings at 1536 dims (Gemini or OpenAI) so no migration is needed.
  - Also confirm: **is Polish the intended output language** for meal names and ingredients? (G-12)

## Resolved

- **Q-01 Export n8n state.** **Answer (2026-12-10):** done by owner (export + API key). Agent kept only MeelPrep workflows (D-05) and wrote the gap analysis (02-n8n-layer.md, G-01…G-13).
- **Q-02 Which Supabase?** **Answer (2026-12-10):** cloud project MeelPrep `https://afjhnfulkjbfjltsptul.supabase.co`. Owner is open to a local DB/MCP. → D-04: cloud = production (owner pushes migrations), local CLI stack for agents (ports 554xx), read-only Supabase MCP for inspection.
- **Q-04 Env vars in `.env.example`.** **Answer (2026-12-10):** done by owner.
- **Q-05 n8n-mcp.** **Answer (2026-12-10):** yes → D-06 (installed locally, telemetry off).
- **Q-06 Quantity semantics.** **Answer (2026-12-10):** delegated: per portion → D-02, migration 0004 + catalog fix.
- **Q-07 Agent working rules.** **Answer (2026-12-10):** branch + PR per item into `develop`, `main` owner-only (D-01). Agents may add dependencies and manage Docker (D-07).
- **Q-08 Version the n8n stack.** **Answer (2026-12-10):** yes, plus "best possible architecture", without agent config or secrets → D-03, D-05. Stack moved to `n8n/stack/`.
