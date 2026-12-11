# Decisions (ADR log)

Settled choices with their reasons. Don't re-open one without a new fact. To change one, add a new entry that supersedes it (`Supersedes D-xx`) and mark the old one.

---

## D-01 Git workflow: feature → develop → main (2026-12-10, owner)

- One branch per backlog item, off `develop`: `feat/F-01-llm-names`, `refactor/R-02-split-repo`, `n8n/N-03-front-door`, `chore/…`, `fix/…`.
- PR into `develop`. Agents may merge their own PR into `develop` once CI (`newman`) is green and the PR checklist is done.
- **`main` is managed only by the owner.** Releases go through a `develop → main` PR that only the owner merges (admin bypass).
- Enforcement: GitHub protection on `main` (PR + 1 approving review + `newman`, no force push/delete) and `develop` (PR + `newman`, no force push/delete). Agents use the owner's GitHub account, so GitHub can't tell them apart: local Claude Code deny rules (`.claude/settings.local.json`, not versioned) block pushing to `main`, `gh pr merge --admin`, editing branch protection, and cloud DB pushes.
- Commits: conventional (`feat(scope): …`, `fix`, `refactor`, `chore`, `docs`), small and logical.

## D-02 `recipe_ingredients.quantity` = amount for ONE portion (2026-12-10, delegated to agent)

- Matches all existing code (the mock and the spec multiply by `menus.portions`; the Gemini prompt already scales totals to N people), and makes cached recipes reusable at any portion count.
- Alternative rejected: a `recipes.servings` column plus scaling. More schema and more LLM-prompt complexity for no current benefit.
- Applied: `src/lib/n8n/catalog.ts` rescaled (28 values), migration `0004_per_portion_quantities.sql` (column comment + data fix, only rows still holding the old value).
- Rule for n8n/LLM: ask for **per-portion** quantities when writing `recipe_ingredients`. Multiply only when aggregating the shopping list.

## D-03 Repository layout: one repo, app at the root, infra as sibling folders (2026-12-10)

```
meelprep/
├── src/                     Next.js app (thin UI + server actions + mock processor)
├── supabase/                Supabase CLI project: config.jsonc, migrations/, seed.sql
├── n8n/
│   ├── stack/               docker compose for the n8n stack (.env gitignored, env.example template)
│   ├── workflows/           MeelPrep workflow JSON (source of truth)
│   ├── credentials.manifest.json   credential names/types the workflows expect (no secrets)
│   └── scripts/             n8n.mjs (API sync), export-from-docker.sh, mcp.mjs (agent MCP launcher)
├── postman/                 OpenAPI contract + collections (contract tests)
├── docs/                    plan.md, ai/ (how it works), journal/ (state, backlog, decisions)
└── .github/                 CI + PR template
```

- Why not `apps/web` + `packages/*` (monorepo tooling): one deployable app, so a workspace manager adds config and CI churn with no reuse to gain. Revisit if a second app appears (e.g. an admin UI or a separate worker). Folders are already split by layer, so moving the app later is mechanical.
- Each layer is versioned next to the code that depends on it: schema (`supabase/`), orchestration (`n8n/`), contract (`postman/` + `src/lib/n8n/contracts.ts`).

## D-04 Database: cloud Supabase is production; agents develop against a local stack (2026-12-10)

- Cloud project **MeelPrep**, ref `afjhnfulkjbfjltsptul`. It holds the real data and is what the app and n8n use today.
- _Update 2026-12-11 (owner):_ there is **no production yet**. The cloud project and the n8n instance hold test data only, so agents may run real app/n8n flows against them (create, generate, approve, shop) to verify features end to end. Unchanged: the owner applies migrations, agents never write tables outside the app/n8n flows, and agents never read `.env*`. Revisit when a real production exists.
- Agents: `pnpm db:start` runs a local Supabase (ports **554xx**, so it doesn't clash with the `dbam` stack on 543xx). Write migrations with `pnpm db:migration <name>`, verify with `pnpm db:reset`, regenerate types with `pnpm db:types`.
- ~~**Only the owner** applies migrations to the cloud~~ _Superseded by D-12 (2026-12-11): agents push merged migrations while the cloud is test data._ Original: (`pnpm exec supabase db push --remote`, after `supabase link`. CLI 3 targets the local stack without `--remote`) once a PR is merged. Agents are denied `db push` / `migration repair`.
- Agents can inspect the cloud via the **Supabase MCP in read-only mode**, scoped to this project (local MCP registration).
- New migrations get timestamp names from the CLI (`supabase migration new`), which avoids number clashes between parallel agent branches. `0001`–`0004` keep their names (they sort before timestamps).
- n8n can target the local DB through a second Supabase credential (`http://host.docker.internal:55421`) for destructive tests.

## D-05 What is versioned (2026-12-10, owner)

- **Versioned:** app code, migrations, Supabase config, n8n compose + MeelPrep workflows + credential manifest, Postman/OpenAPI, docs/journal, shared agent instructions (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`).
- **Not versioned:** secrets (`.env*` except `.env.example`, `n8n/stack/.env`), per-machine agent/editor tool config (`.claude/`, `.mcp.json`, `.cursor/settings.json`), local runtime state (`supabase/.temp`), non-MeelPrep n8n workflows (experiments stay in the instance).
- MCP servers are registered per machine (`claude mcp add --scope local …`). Commands are in `n8n/README.md` and `docs/ai/supabase.md`.

## D-06 Agent tooling for n8n: public API + n8n-mcp, telemetry off (2026-12-10, owner approved n8n-mcp)

- `pnpm n8n …` (repo script, public API) is the canonical sync path: pull → edit → push → test → pull → commit.
- `n8n-mcp` 2.106.0 (pinned in `n8n/scripts/mcp.mjs`) gives agents node schemas, validation, templates and execution inspection. Its usage telemetry (which uploads workflow structures and prompt "intent" text) is **disabled** (`N8N_MCP_TELEMETRY_DISABLED=true`).
- Workflow files in git stay the source of truth. Anything changed through MCP or the UI must be `pnpm n8n pull`-ed and committed.

## D-07 Agents may add dependencies and manage Docker (2026-12-10, owner)

- New dependencies are allowed when justified in the PR description (why, alternatives). Prefer small, maintained packages. Use `pnpm add`.
- Agents may start/stop the n8n stack (`pnpm n8n:up/down`) and the local Supabase stack (`pnpm db:start/stop`). They must never delete Docker volumes (`docker compose down -v`, `docker volume rm`): `n8n_n8n-data` holds the encryption key and credentials.

## D-08 LLM stays Google Gemini, output stays Polish (2026-12-10, owner)

- Owner answer to Q-03: "stick to what was used before".
- **Generation:** Google Gemini via the existing n8n credential "Google Gemini(PaLM) Api account". Models as in the live workflow: `gemini-3-flash-preview` for meal names, `gemini-3.1-flash-lite` for ingredients. A rebuild may change the model version within Gemini, but must say so in its PR.
- **Language:** meal names and ingredients stay in **Polish** (as the live workflow does). Ingredient dedupe, `used_for` and `display_name` must use the same language. The mock catalog stays English. It's a test double, not a product surface.
- **Embeddings (when F-03 starts):** `gemini-embedding-001` with `outputDimensionality: 1536`, so the existing `recipes.embedding vector(1536)` + HNSW needs no migration.
- No new provider accounts or keys are needed.

## D-09 n8n webhook secret comes from the stack env (2026-12-10, owner)

- The front door compares `x-webhook-secret` with `$env.MEELPREP_WEBHOOK_SECRET`. `compose.yml` passes it from `n8n/stack/.env` and sets `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` so expressions can read it. Its value must equal the app's `N8N_WEBHOOK_SECRET`. Empty value → every request gets 401 (fail closed).
- Chosen over n8n Header Auth (it answers with its own 403 body, which breaks the contract) and over a DB row (an extra round-trip, and the secret would sit in the cloud DB). n8n Variables need a paid license.
- Accepted trade-off: anyone who can edit workflows can read the n8n container's env vars. The encryption key isn't among them (it lives in the volume's config file). The instance is local and single-user.
- Same PR: `N8N_RUNNERS_AUTO_SHUTDOWN_TIMEOUT='0'` keeps the Code-node runner warm, so the front door answers within the < 2 s contract (N-R8).

## D-10 n8n job lifecycle: parent/child workflows, app owns recovery (2026-12-10)

- **MeelPrep - Generate menu** (parent) = HTTP contract + job lifecycle: front door → `running` → Execute Workflow → `done` | `error`. **MeelPrep - Process job** (child) = action logic. A failure anywhere in the child lands on one error output. No Error Trigger workflow needed (it would need an n8n API credential to read the failed execution's input).
- Job transitions out of `running` happen **only while the job is still `running`** (`WHERE status='running'`), in n8n and in the mock. A job the app already failed as stale stays failed.
- Results are written only after a late-write guard (job still `running`).
- **Recovery of the menu is owned by the app** (`reconcileWaitingMenu`, R-05). n8n only records the job outcome. Duplicating `recoverWaitingMenu` in n8n would mean two implementations to keep in sync.
- The child reads the payload from the job row (`generation_jobs.request`), the DB source of truth, not from the HTTP body.
- _Update 2026-12-10 (N-04):_ products now use `gemini-3-flash-preview` too. `gemini-3.1-flash-lite` answered 503 on every call over ~15 min of testing (3 retries each). Switch back by editing `Generate products` → `modelId` if it recovers and cost matters.

## D-11 n8n writes the shopping list through Postgres RPCs (2026-12-10, N-06)

- `generate_shopping` in n8n calls two functions (migration `20261210134710_n06_shopping_rpcs.sql`) over PostgREST with the service role: `mp_shopping_plan(meals)` (cache hits vs misses) and `mp_write_shopping_list(job_id, meals)` (all writes, one transaction). Execute is revoked from `anon`/`authenticated`.
- Why not Supabase/HTTP table nodes: the write is delete + insert + renumber over 6 tables. Without a transaction a failure leaves an empty or half list. PostgREST can't upsert on the `lower(name)` index of `recipes`. The late-write guard (D-10) is exact under `SELECT … FOR UPDATE` on the job row, instead of a read-then-write gap.
- Cache hit = a recipe **with stored ingredients and the same name** (the linked one first). Renamed meals never reuse their old recipe (rule 5). Misses get **one-portion** ingredients from Gemini (D-02). The function multiplies by `menus.portions`.
- The Supabase URL is written in the two HTTP Request nodes (the credential doesn't expose its host to other nodes). It's the public project URL, not a secret. Test copies rewrite it to the local stack.
- Deploy order: migration on the cloud first, then publish the workflow (00-project-state → Owner to-do).
- This is the shopping slice of R-06. The mock keeps its TypeScript writes until R-06 moves it onto the same RPCs.

## D-12 Agents push merged migrations to the cloud while it is test data (2026-12-11, owner)

Supersedes the migration clause of D-04. The owner asked for it ("it is just test env so there is no risk"), changed the agent permissions on this machine, and told the agent to write this rule.

- **Allowed:** an agent pushes migrations to the cloud project (`afjhnfulkjbfjltsptul`) once their PR is **merged into `develop`**. The CLI is linked and authenticates with the owner's stored login (it creates a temporary login role), so no DB password is needed.
- **Procedure:**
  1. Run it from a checkout of `develop` that holds the linked state (`supabase/.temp`, i.e. the main folder; worktrees aren't linked).
  2. `pnpm exec supabase db push --remote --dry-run`. It must list **only** the migrations that were just merged.
  3. `pnpm exec supabase db push --remote --yes`. CLI 3.6 refuses in agent mode without `--yes` (HostedMutationConsentRequiredError). Pass it only after the dry run in step 2 has shown the expected list.
  4. Verify with `pnpm db:remote:list` and the Supabase MCP `list_migrations`.
  5. Only then publish an n8n workflow that depends on it (the N-06 rule).
  6. Record the push in the log entry.
- **Still not allowed:** `migration repair`, `db reset` against the cloud (`--linked` / `--db-url`), pushing migrations from an unmerged branch, `--include-all` (out-of-order history) without asking, editing a merged migration, and writing cloud tables outside the app/n8n flows (D-04).
- **Enforcement** (`.claude/settings.local.json`, per machine, D-05): the `db push` denies are removed, `Bash(pnpm exec supabase db push --remote*)` is allowed, `migration repair` stays denied, and cloud `db reset --linked` / `--db-url` are denied. The CLI prints `production` as the environment of this project. That's a Supabase label, not this project's status.
- **Revisit** when a real production exists: then migrations go back to the owner (or to CI with a review gate).
