# n8n layer — workflows as code

n8n owns MeelPrep's generation logic (meal names, ingredients, shopping aggregation).
This folder makes the layer **versioned, reproducible and agent-editable**:

| Path | What | Versioned |
| --- | --- | --- |
| `stack/compose.yml`, `stack/searxng-settings.yml` | Docker stack (n8n 2.36.7, task runners, AI sandbox, searxng) | ✅ |
| `stack/env.example` | Names of the stack's env vars (template) | ✅ |
| `stack/.env` | Stack secrets | ❌ gitignored, never read by agents |
| `workflows/*.json` | **Source of truth** for MeelPrep workflows (normalized: sorted keys, nodes sorted, no volatile fields) | ✅ |
| `credentials.manifest.json` | Credentials the workflows reference (id, name, type, used by). Derived from workflow JSON, no secrets | ✅ |
| `scripts/n8n.mjs` | Sync CLI over the n8n public API (`pnpm n8n …`) | ✅ |
| `scripts/export-from-docker.sh` | CLI export when the API is unavailable (`pnpm n8n:export-docker`) | ✅ |
| `scripts/mcp.mjs` | Launcher for `n8n-mcp` (agent MCP server) | ✅ |

**Only MeelPrep workflows are versioned**: names starting with `MeelPrep` or tagged `meelprep` (D-05). Other workflows on the instance are private experiments. `pull` skips them.

Decisions behind this: [`docs/journal/decisions.md`](../docs/journal/decisions.md) D-03, D-05, D-06, D-07. Spec and known gaps: [`docs/journal/02-n8n-layer.md`](../docs/journal/02-n8n-layer.md).

---

## Run the stack

```bash
cp n8n/stack/env.example n8n/stack/.env   # first time on a new machine; fill values (or reuse an existing .env)
pnpm n8n:up        # docker compose -f n8n/stack/compose.yml up -d  → http://localhost:5678
pnpm n8n:logs
pnpm n8n:down      # keeps volumes
```

The compose project name is pinned to `n8n`, so the stack always reuses the volume **`n8n_n8n-data`** (workflows, credentials, encryption key). **Never** run `down -v` or remove that volume: credentials become unrecoverable.

## One-time setup per machine (human)

0. `stack/.env`: set `MEELPREP_WEBHOOK_SECRET` to the **same value** as `N8N_WEBHOOK_SECRET` in `meelprep/.env.local`, then `pnpm n8n:up` (recreates n8n with it).
1. n8n → **Settings → n8n API → Create an API key**. Put `N8N_API_URL=http://localhost:5678/api/v1` and `N8N_API_KEY=…` in `meelprep/.env.local`.
2. Register the agent MCP servers (local scope, not versioned):
   ```bash
   claude mcp add --scope local n8n-mcp -- node "$PWD/n8n/scripts/mcp.mjs"
   claude mcp add --scope local --transport http supabase "https://mcp.supabase.com/mcp?project_ref=afjhnfulkjbfjltsptul&read_only=true"
   ```
   Then `/mcp` → authenticate `supabase` once.
3. The credentials in `credentials.manifest.json` must exist in the instance **with the same names** (create them in the UI. Agents can't handle secrets).

---

## Agent loop: changing a workflow

```bash
git switch develop && git pull && git switch -c n8n/N-03-front-door
pnpm n8n status                 # API reachable? which remote workflows map to which files, and whether each MeelPrep draft is published
pnpm n8n pull                   # ALWAYS first: picks up UI edits (they show in git diff; commit them separately)
# edit n8n/workflows/<name>.json  (or build via n8n-mcp, then pull)
pnpm n8n push n8n/workflows/<name>.json
pnpm n8n activate n8n/workflows/<name>.json   # production webhook URL requires an active workflow
# trigger it (see Testing), then inspect:
pnpm n8n executions n8n/workflows/<name>.json 5
pnpm n8n execution <executionId>  # per-node output and errors
pnpm n8n pull && pnpm n8n check   # file = instance, no hardcoded secrets
git commit … && gh pr create --base develop
```

Rules:

- **Pull before push.** `push` overwrites the remote definition. `pnpm n8n diff <file>` shows drift.
- **New workflow:** name it `MeelPrep - …` and create the JSON without `id`. `push` creates it and writes the id back.
- **Credentials:** reference `{ "id", "name" }` from the manifest. Never put keys in node parameters, Set/Code nodes or HTTP headers (`pnpm n8n check` blocks that).
- **Node ids/positions:** keep existing node `id`s stable. New nodes need a UUID `id`, a `position`, and a `typeVersion` this n8n version supports. `n8n-mcp` (`get_node`, `validate_workflow`) knows the schemas.
- **Connections** are keyed by node **name**. A rename must update `connections` and expressions (`$('Old name')`).
- **Code nodes** run in the external `runners` container. Plain JS, no npm imports. Start with a `Why Code:` note. Cover their logic in `n8n/tests/*.test.mjs` (`pnpm test:n8n`, runs in CI). The tests execute the node's `jsCode` from the workflow JSON with a stubbed `# n8n layer — workflows as code

n8n owns MeelPrep's generation logic (meal names, ingredients, shopping aggregation).
This folder makes the layer **versioned, reproducible and agent-editable**:

| Path | What | Versioned |
| --- | --- | --- |
| `stack/compose.yml`, `stack/searxng-settings.yml` | Docker stack (n8n 2.36.7, task runners, AI sandbox, searxng) | ✅ |
| `stack/env.example` | Names of the stack's env vars (template) | ✅ |
| `stack/.env` | Stack secrets | ❌ gitignored, never read by agents |
| `workflows/*.json` | **Source of truth** for MeelPrep workflows (normalized: sorted keys, nodes sorted, no volatile fields) | ✅ |
| `credentials.manifest.json` | Credentials the workflows reference (id, name, type, used by). Derived from workflow JSON, no secrets | ✅ |
| `scripts/n8n.mjs` | Sync CLI over the n8n public API (`pnpm n8n …`) | ✅ |
| `scripts/export-from-docker.sh` | CLI export when the API is unavailable (`pnpm n8n:export-docker`) | ✅ |
| `scripts/mcp.mjs` | Launcher for `n8n-mcp` (agent MCP server) | ✅ |

**Only MeelPrep workflows are versioned**: names starting with `MeelPrep` or tagged `meelprep` (D-05). Other workflows on the instance are private experiments. `pull` skips them.

Decisions behind this: [`docs/journal/decisions.md`](../docs/journal/decisions.md) D-03, D-05, D-06, D-07. Spec and known gaps: [`docs/journal/02-n8n-layer.md`](../docs/journal/02-n8n-layer.md).

---

## Run the stack

```bash
cp n8n/stack/env.example n8n/stack/.env   # first time on a new machine; fill values (or reuse an existing .env)
pnpm n8n:up        # docker compose -f n8n/stack/compose.yml up -d  → http://localhost:5678
pnpm n8n:logs
pnpm n8n:down      # keeps volumes
```

The compose project name is pinned to `n8n`, so the stack always reuses the volume **`n8n_n8n-data`** (workflows, credentials, encryption key). **Never** run `down -v` or remove that volume: credentials become unrecoverable.

## One-time setup per machine (human)

0. `stack/.env`: set `MEELPREP_WEBHOOK_SECRET` to the **same value** as `N8N_WEBHOOK_SECRET` in `meelprep/.env.local`, then `pnpm n8n:up` (recreates n8n with it).
1. n8n → **Settings → n8n API → Create an API key**. Put `N8N_API_URL=http://localhost:5678/api/v1` and `N8N_API_KEY=…` in `meelprep/.env.local`.
2. Register the agent MCP servers (local scope, not versioned):
   ```bash
   claude mcp add --scope local n8n-mcp -- node "$PWD/n8n/scripts/mcp.mjs"
   claude mcp add --scope local --transport http supabase "https://mcp.supabase.com/mcp?project_ref=afjhnfulkjbfjltsptul&read_only=true"
   ```
   Then `/mcp` → authenticate `supabase` once.
3. The credentials in `credentials.manifest.json` must exist in the instance **with the same names** (create them in the UI. Agents can't handle secrets).

---

## Agent loop: changing a workflow

```bash
git switch develop && git pull && git switch -c n8n/N-03-front-door
pnpm n8n status                 # API reachable? which remote workflows map to which files, and whether each MeelPrep draft is published
pnpm n8n pull                   # ALWAYS first: picks up UI edits (they show in git diff; commit them separately)
# edit n8n/workflows/<name>.json  (or build via n8n-mcp, then pull)
pnpm n8n push n8n/workflows/<name>.json
pnpm n8n activate n8n/workflows/<name>.json   # production webhook URL requires an active workflow
# trigger it (see Testing), then inspect:
pnpm n8n executions n8n/workflows/<name>.json 5
pnpm n8n execution <executionId>  # per-node output and errors
pnpm n8n pull && pnpm n8n check   # file = instance, no hardcoded secrets
git commit … && gh pr create --base develop
```

Rules:

- **Pull before push.** `push` overwrites the remote definition. `pnpm n8n diff <file>` shows drift.
- **New workflow:** name it `MeelPrep - …` and create the JSON without `id`. `push` creates it and writes the id back.
- **Credentials:** reference `{ "id", "name" }` from the manifest. Never put keys in node parameters, Set/Code nodes or HTTP headers (`pnpm n8n check` blocks that).
- **Node ids/positions:** keep existing node `id`s stable. New nodes need a UUID `id`, a `position`, and a `typeVersion` this n8n version supports. `n8n-mcp` (`get_node`, `validate_workflow`) knows the schemas.
- **Connections** are keyed by node **name**. A rename must update `connections` and expressions (`$('Old name')`).
.
- **Two workflows** (D-10): `MeelPrep - Generate menu` (webhook, contract, job lifecycle) calls `MeelPrep - Process job` (actions) by id. n8n 2.x only publishes a parent whose sub-workflows are published, so push + activate the child first. The child reads the payload from the job row (`$json.request`).
- **Webhook path** of the live workflow is `d20355ba-61ae-44da-bdec-22c0bee6a605`. Keep it, or the app's `N8N_WEBHOOK_URL` breaks.
- **Destructive tests** (deleting/replacing rows): use the local Supabase (`pnpm db:start`). The instance has a credential **"Supabase local (dev)"** (`http://host.docker.internal:55421`, local CLI demo key) for throwaway test copies of the workflows with their own webhook path (see logs N-03/N-04; tooling: N-10). The default credential writes to the **cloud** database (real data).

### n8n-mcp vs `pnpm n8n`

Use `n8n-mcp` to **look things up and validate** (node parameters, versions, `validate_workflow`, templates) and optionally to apply partial updates. The repo file stays the source of truth: anything changed through MCP or the UI must be `pnpm n8n pull`-ed and committed. Its telemetry is disabled in `scripts/mcp.mjs` (it would otherwise upload workflow structures).

---

## What the MeelPrep workflow must do

Contract: [`src/lib/n8n/contracts.ts`](../src/lib/n8n/contracts.ts), [`postman/MeelPrep.openapi.yaml`](../postman/MeelPrep.openapi.yaml).
Reference implementation (same writes): [`src/lib/n8n/handlers.ts`](../src/lib/n8n/handlers.ts) + write helpers in [`src/data/repo.ts`](../src/data/repo.ts).
Full write matrix + gap analysis: [`docs/journal/02-n8n-layer.md`](../docs/journal/02-n8n-layer.md).

| Step | Behavior | Why |
| --- | --- | --- |
| Auth | `x-webhook-secret` must equal `$env.MEELPREP_WEBHOOK_SECRET` (from `stack/.env`, D-09). Unset → everything `401 {"error":"Unauthorized"}` | Postman contract |
| Validate | Same rules as `isN8nPayload()` → else `400 {"error":"Invalid payload"}` | Postman contract |
| Respond | `200 {"ok":true}` **immediately**, then process | Postman asserts < 2 s; LLM work takes longer |
| Route | `generate_menu` / `regenerate_meals` / `generate_shopping` | |
| Job | `generation_jobs` **where `id = job_id`**: `running` → `done`, or `error` + message | UI + audit |
| Quantities | `recipe_ingredients.quantity` is **per portion**. Multiply by `portions` only when aggregating the shopping list | D-02 |

---

## Networking

| From → To | URL |
| --- | --- |
| Next.js (host) → n8n | `http://localhost:5678/webhook/<path>` (active workflow), `/webhook-test/<path>` while listening in the editor |
| n8n (container) → Supabase cloud | `https://afjhnfulkjbfjltsptul.supabase.co` |
| n8n (container) → local Supabase | `http://host.docker.internal:55421` |
| n8n (container) → Next.js dev | `http://host.docker.internal:3000` |

## Testing a live workflow

```bash
# Contract suite against n8n instead of the mock (fake ids: the workflow must tolerate unknown menu/job ids)
# webhookTarget=n8n: n8n answers unparseable JSON with its own 422 before the workflow runs (N-R7)
# Valid cases continue into the real processing (cloud DB + Gemini). For pure front-door work, test a throwaway
# copy whose post-200 branch is a No-Op, as N-03 did (log 2026-12-10-N-03-front-door).
E="--env-var baseUrl=http://localhost:5678 --env-var webhookPath=/webhook/<path> --env-var webhookSecret=<secret> --env-var webhookTarget=n8n"
pnpm postman:test $=E
pnpm postman:test:data $=E   # data-driven cases use the secret dev-webhook-secret

# End-to-end: point the app at n8n and click through the smoke test in AGENTS.md
N8N_WEBHOOK_URL=http://localhost:5678/webhook/<path> pnpm dev
```
