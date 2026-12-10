# MeelPrep in Postman

This directory is the portable copy of the Postman assets used to document and
test MeelPrep. The live copies are in the private **Amakoz** workspace.

## What is covered

- OpenAPI 3.0 contract with an `action` discriminator and three payload shapes.
- Positive, negative, schema, security, and response-time assertions.
- Collection variables plus local, mock, and optional Supabase environment data.
- Dynamic UUIDs in pre-request scripts.
- Data-driven testing from a JSON iteration file.
- Read-only Supabase PostgREST smoke tests with chained IDs.
- Saved response examples and a public, example-only mock.
- A dedicated non-mutating monitor collection and daily cloud monitor.
- Newman scripts and a GitHub Actions JUnit artifact.

Next.js Server Actions are intentionally absent. They are React's internal
transport and are not a stable public REST contract.

## Files

- `MeelPrep.openapi.yaml` — canonical webhook API definition.
- `MeelPrep.postman_collection.json` — executable contract + PostgREST suite.
- `MeelPrep.Local.postman_environment.json` — safe local defaults.
- `webhook-cases.json` — Collection Runner/Newman iteration data.
- `MeelPrep.Mock_Fixtures.postman_collection.json` — deterministic saved examples.
- `MeelPrep.Mock.postman_environment.json` — hosted mock URL.
- `MeelPrep.Mock_Monitor.postman_collection.json` — safe cloud health check.

## Import and run

1. In Postman, import the collection and the environment you need.
2. Start MeelPrep with `pnpm dev`.
3. Select **MeelPrep - Local**.
4. Run the `Webhook contract` folder.
5. For data-driven tests, use `webhook-cases.json` as the Runner data file.

The equivalent CLI commands are:

```bash
pnpm postman:test
pnpm postman:test:data
pnpm postman:test:mock
```

To test the Supabase read model, put the project URL and a
publishable/anon key into a **local value** in Postman, then run:

```bash
pnpm postman:test:supabase
```

The checked-in environment deliberately leaves both values blank.

## Live Postman assets

- Workspace: `Amakoz` (`7c50089e-32f4-4b7b-9dd8-d67821d96dc7`)
- Main collection:
  [MeelPrep](https://go.postman.co/collection/8942246-31ae880d-4a7d-43bc-829e-825050bff0a3)
- OpenAPI spec: `MeelPrep Automation Webhook API`
- Mock fixtures:
  [MeelPrep Mock Fixtures](https://go.postman.co/collection/58280625-67b30bad-5342-408b-9fe2-ad2f2ff83708)
- Monitor collection:
  [MeelPrep Mock Monitor](https://go.postman.co/collection/58280625-57c4c1f5-824f-439e-ad8d-5eaa4619e23c)
- Public example mock:
  `https://52ba3fec-7576-42ae-a2cc-5a1d66dc4abc.mock.pstmn.io`
- Daily monitor: `MeelPrep Mock Contract - Daily` at 08:00 Europe/Warsaw.

The hosted mock contains examples only. It does not expose Supabase, n8n, user
data, or production credentials.

## Variables and secrets

| Variable | Use | Safe to share? |
| --- | --- | --- |
| `baseUrl` | Next.js, n8n, or Postman mock origin | Yes |
| `webhookPath` | Webhook route appended to `baseUrl` | Yes |
| `webhookSecret` | `x-webhook-secret` value | No, except the local demo value |
| `webhookTarget` | Set to `n8n` when `baseUrl` is n8n. Its platform answers malformed JSON with 422 (journal N-R7) | No (default: app) |
| `demoUserId` | Seeded demo profile | Yes |
| `supabaseUrl` | Supabase project URL | Usually, but keep environment-specific |
| `supabaseAnonKey` | Publishable/anon Data API key | Client-safe by design; still keep out of examples |
| `menuId`, `shoppingListId` | Chained runtime IDs | Yes |

Never put `SUPABASE_SERVICE_ROLE_KEY` in Postman, a shared environment, a
collection, CI logs, or client code. The optional Supabase folder is read-only
and must use RLS with a publishable/anon key.

## Mock and monitor design

The executable collection can target a real processor and therefore may cause
database writes. The cloud monitor must not do that. Its dedicated collection
calls only the public Postman example mock and checks status, JSON shape, and
latency. This separation prevents scheduled jobs from mutating a live menu.

## Keeping code and Postman synchronized

When `src/lib/n8n/contracts.ts` changes:

1. Update `MeelPrep.openapi.yaml`.
2. Update relevant request bodies and tests in the main collection.
3. Run `pnpm postman:test` and `pnpm postman:test:data`.
4. Update the Spec Hub file and live collection.
5. Re-run the cloud monitor if mock examples changed.
