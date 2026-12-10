# Open questions / needs a human

Answer inline (`**Answer (date):** …`) and move the item to "Resolved". Agents: don't guess these. Pick unblocked work.

## Open

_No open questions._

## Resolved

- **Q-01 Export n8n state.** **Answer (2026-12-10):** done by owner (export + API key). Agent kept only MeelPrep workflows (D-05) and wrote the gap analysis (02-n8n-layer.md, G-01…G-13).
- **Q-02 Which Supabase?** **Answer (2026-12-10):** cloud project MeelPrep `https://afjhnfulkjbfjltsptul.supabase.co`. Owner is open to a local DB/MCP. → D-04: cloud = production (owner pushes migrations), local CLI stack for agents (ports 554xx), read-only Supabase MCP for inspection.
- **Q-03 LLM provider + output language.** **Answer (2026-12-10):** keep what was used before → D-08 (Gemini, Polish output, `gemini-embedding-001` @1536 for embeddings).
- **Q-04 Env vars in `.env.example`.** **Answer (2026-12-10):** done by owner.
- **Q-05 n8n-mcp.** **Answer (2026-12-10):** yes → D-06 (installed locally, telemetry off).
- **Q-06 Quantity semantics.** **Answer (2026-12-10):** delegated: per portion → D-02, migration 0004 + catalog fix.
- **Q-07 Agent working rules.** **Answer (2026-12-10):** branch + PR per item into `develop`, `main` owner-only (D-01). Agents may add dependencies and manage Docker (D-07).
- **Q-08 Version the n8n stack.** **Answer (2026-12-10):** yes, plus "best possible architecture", without agent config or secrets → D-03, D-05. Stack moved to `n8n/stack/`.
