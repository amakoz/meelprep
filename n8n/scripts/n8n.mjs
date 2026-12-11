#!/usr/bin/env node
// n8n workflow-as-code for MeelPrep. No dependencies (Node >= 20.12).
//
//   pnpm n8n status                    API reachable? list remote workflows vs local files,
//                                      and per MeelPrep workflow: published = draft, or ⚠ draft not published
//   pnpm n8n pull [--all | <id|name>…] download MeelPrep workflows into n8n/workflows/ (normalized)
//                                      --everything also pulls non-MeelPrep workflows (don't commit those)
//   pnpm n8n push <file…>              create or update workflows on the instance
//   pnpm n8n diff <file>               local file vs instance (normalized)
//   pnpm n8n activate <file|id>        activate (deactivate likewise)
//   pnpm n8n executions <file|id> [N]  last N executions with status
//   pnpm n8n execution <executionId>   one execution with full node data (debugging)
//   pnpm n8n check                     scan local workflow files for hardcoded secrets
//   pnpm n8n import-dir <dir>          normalize a CLI export (export-from-docker.sh uses it)
//   pnpm n8n manifest                  rebuild credentials.manifest.json from workflow files (no secrets)
//
// Versioned = project workflows only: name starts with "MeelPrep" or tagged "meelprep".
//
// Env (read from the shell, then meelprep/.env.local if present):
//   N8N_API_URL  default http://localhost:5678/api/v1
//   N8N_API_KEY  n8n → Settings → n8n API → Create an API key

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const N8N_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_DIR = resolve(N8N_DIR, "..");
const WORKFLOWS_DIR = join(N8N_DIR, "workflows");
const MANIFEST_FILE = join(N8N_DIR, "credentials.manifest.json");

const envFile = join(REPO_DIR, ".env.local");
if (existsSync(envFile) && typeof process.loadEnvFile === "function") {
  // Does not override variables already set in the shell.
  process.loadEnvFile(envFile);
}

const API_URL = (process.env.N8N_API_URL || "http://localhost:5678/api/v1").replace(/\/$/, "");
const API_KEY = process.env.N8N_API_KEY || "";

// Only these settings keys are accepted by PUT/POST /workflows on the public API.
const ALLOWED_SETTINGS = new Set([
  "executionOrder",
  "saveExecutionProgress",
  "saveManualExecutions",
  "saveDataErrorExecution",
  "saveDataSuccessExecution",
  "executionTimeout",
  "errorWorkflow",
  "timezone",
  "callerPolicy",
  "callerIds",
  "timeSavedPerExecution",
  "availableInMCP",
]);

const SECRET_PATTERNS = [
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/, "JWT (Supabase anon/service key?)"],
  [/sb_secret_[A-Za-z0-9_-]{10,}/, "Supabase secret key"],
  [/sk-(proj-|ant-)?[A-Za-z0-9_-]{20,}/, "OpenAI/Anthropic API key"],
  [/xox[abp]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
];

// ---------- helpers ----------

/** Only MeelPrep workflows are versioned; other workflows on the instance stay private experiments. */
function isProjectWorkflow(workflow) {
  const tags = (workflow.tags ?? []).map((tag) => (typeof tag === "string" ? tag : tag.name).toLowerCase());
  return /^meelprep\b/i.test(workflow.name ?? "") || tags.includes("meelprep");
}

function die(message, code = 1) {
  console.error(`✖ ${message}`);
  process.exit(code);
}

function slugify(name) {
  return (
    String(name)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-") || "workflow"
  );
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

/** Strip volatile/instance-only fields so git diffs show real changes only. */
function normalize(workflow) {
  const nodes = [...(workflow.nodes ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const out = {
    id: workflow.id,
    name: workflow.name,
    active: Boolean(workflow.active),
    tags: (workflow.tags ?? []).map((tag) => (typeof tag === "string" ? tag : tag.name)).sort(),
    settings: workflow.settings ?? {},
    nodes,
    connections: workflow.connections ?? {},
  };
  return sortKeys(out);
}

function toApiBody(workflow) {
  const settings = Object.fromEntries(
    Object.entries(workflow.settings ?? {}).filter(([key]) => ALLOWED_SETTINGS.has(key)),
  );
  return {
    name: workflow.name,
    nodes: workflow.nodes,
    connections: workflow.connections ?? {},
    settings,
  };
}

function scanSecrets(workflow) {
  const hits = [];
  for (const node of workflow.nodes ?? []) {
    const text = JSON.stringify(node.parameters ?? {});
    for (const [pattern, label] of SECRET_PATTERNS) {
      if (pattern.test(text)) hits.push(`${node.name}: ${label}`);
    }
  }
  return hits;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    die(`Cannot parse ${file}: ${error.message}`);
  }
}

function writeJson(file, data) {
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

function localWorkflows() {
  if (!existsSync(WORKFLOWS_DIR)) return [];
  return readdirSync(WORKFLOWS_DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => ({ file: join(WORKFLOWS_DIR, file), data: readJson(join(WORKFLOWS_DIR, file)) }));
}

/** Save a workflow; reuse the existing file that holds the same id so renames keep history. */
function saveWorkflow(workflow) {
  mkdirSync(WORKFLOWS_DIR, { recursive: true });
  const normalized = normalize(workflow);
  const existing = localWorkflows().find((entry) => entry.data.id === normalized.id);
  const file = existing?.file ?? join(WORKFLOWS_DIR, `${slugify(normalized.name)}.json`);
  writeJson(file, normalized);
  const secrets = scanSecrets(normalized);
  const rel = file.replace(`${REPO_DIR}/`, "");
  if (secrets.length) {
    console.warn(`⚠ ${rel} — hardcoded secret-like values, move them to n8n credentials before committing:`);
    for (const hit of secrets) console.warn(`    ${hit}`);
  } else {
    console.log(`✓ ${rel}`);
  }
  return secrets.length;
}

async function api(method, path, body) {
  if (!API_KEY) {
    die("N8N_API_KEY is not set. Create one in n8n → Settings → n8n API and put it in meelprep/.env.local");
  }
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "X-N8N-API-KEY": API_KEY,
        accept: "application/json",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    die(`Cannot reach ${API_URL} (${error.cause?.code ?? error.message}). Is the n8n stack running?`);
  }
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(`${method} ${path} → ${response.status}: ${data?.message ?? text}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function listRemote() {
  const all = [];
  let cursor;
  do {
    const query = new URLSearchParams({ limit: "250" });
    if (cursor) query.set("cursor", cursor);
    const page = await api("GET", `/workflows?${query}`);
    all.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return all;
}

/** Accept a file path, a workflow id, or a workflow name. */
async function resolveId(ref) {
  if (ref.endsWith(".json")) {
    const data = readJson(resolve(ref));
    if (!data.id) die(`${ref} has no id yet — push it first`);
    return data.id;
  }
  const remote = await listRemote();
  const match = remote.find((wf) => wf.id === ref) ?? remote.find((wf) => wf.name === ref);
  if (!match) die(`No workflow with id or name "${ref}"`);
  return match.id;
}

// ---------- commands ----------

/**
 * n8n 2.x keeps a draft (`versionId`) and a published version (`activeVersionId`).
 * Webhooks and Execute Workflow calls run the published one, so a pushed draft
 * changes nothing until it's activated again.
 */
function publishState(full) {
  const draft = full.versionId ?? null;
  const published = full.activeVersionId ?? full.activeVersion?.versionId ?? null;
  const short = (id) => String(id).slice(0, 8);
  const when = full.updatedAt ? `, draft saved ${full.updatedAt}` : "";
  if (!draft) return "version info not returned by this n8n";
  if (!published) return `draft ${short(draft)}, not published${when}`;
  if (published === draft) return `published = draft (${short(draft)})${when}`;
  return `⚠ draft ${short(draft)} is NOT published (live: ${short(published)})${when} → pnpm n8n activate <file>`;
}

async function status() {
  const remote = await listRemote();
  const local = localWorkflows();
  console.log(`n8n API ${API_URL} — ${remote.length} workflow(s)\n`);
  for (const wf of remote) {
    const file = local.find((entry) => entry.data.id === wf.id);
    const where = file
      ? file.file.replace(`${REPO_DIR}/`, "")
      : isProjectWorkflow(wf)
        ? "(not pulled)"
        : "(not versioned: not a MeelPrep workflow)";
    console.log(`${wf.active ? "●" : "○"} ${wf.id}  ${wf.name}  →  ${where}`);
    if (isProjectWorkflow(wf)) console.log(`    ${publishState(await api("GET", `/workflows/${wf.id}`))}`);
  }
  for (const entry of local) {
    if (!remote.some((wf) => wf.id === entry.data.id)) {
      console.log(`? ${entry.data.id ?? "(no id)"}  ${entry.data.name}  local only: ${basename(entry.file)}`);
    }
  }
}

async function pull(args) {
  const remote = await listRemote();
  const named = args.filter((arg) => !arg.startsWith("--"));
  const targets = args.includes("--everything")
    ? remote
    : named.length === 0
      ? remote.filter(isProjectWorkflow)
      : remote.filter((wf) => named.includes(wf.id) || named.includes(wf.name));
  if (targets.length === 0) die("Nothing matched");
  let flagged = 0;
  for (const wf of targets) {
    const full = await api("GET", `/workflows/${wf.id}`);
    flagged += saveWorkflow(full);
  }
  credentialsManifest();
  if (flagged) process.exitCode = 2;
}

async function push(files) {
  if (files.length === 0) die("Usage: push <file…>");
  for (const ref of files) {
    const file = resolve(ref);
    const data = readJson(file);
    const body = toApiBody(data);
    let result;
    let exists = false;
    if (data.id) {
      try {
        await api("GET", `/workflows/${data.id}`);
        exists = true;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    if (exists) {
      result = await api("PUT", `/workflows/${data.id}`, body);
      console.log(`↑ updated ${result.name} (${result.id})`);
    } else {
      result = await api("POST", "/workflows", body);
      console.log(`↑ created ${result.name} (${result.id}) — id written back to ${basename(file)}`);
    }
    writeJson(file, normalize({ ...result, tags: data.tags }));
  }
}

async function diff(ref) {
  if (!ref) die("Usage: diff <file>");
  const local = normalize(readJson(resolve(ref)));
  const remote = normalize(await api("GET", `/workflows/${local.id}`));
  const a = JSON.stringify(local, null, 2).split("\n");
  const b = JSON.stringify(remote, null, 2).split("\n");
  if (a.join("\n") === b.join("\n")) {
    console.log("No differences.");
    return;
  }
  // Minimal line diff: good enough to spot drift; use git diff after `pull` for detail.
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    if (a[i] !== b[i]) {
      if (a[i] !== undefined) console.log(`- local  ${a[i]}`);
      if (b[i] !== undefined) console.log(`+ remote ${b[i]}`);
    }
  }
  process.exitCode = 1;
}

async function setActive(ref, active) {
  const id = await resolveId(ref);
  const result = await api("POST", `/workflows/${id}/${active ? "activate" : "deactivate"}`);
  console.log(`${result.active ? "●" : "○"} ${result.name} is now ${result.active ? "active" : "inactive"}`);
}

async function executions(ref, limit = "10") {
  const id = await resolveId(ref);
  const page = await api("GET", `/executions?workflowId=${id}&limit=${Number(limit) || 10}`);
  for (const ex of page.data) {
    console.log(`${ex.id}  ${ex.status ?? (ex.finished ? "success" : "?")}  ${ex.mode}  ${ex.startedAt}  →  ${ex.stoppedAt ?? "running"}`);
  }
}

async function execution(executionId) {
  if (!executionId) die("Usage: execution <executionId>");
  const ex = await api("GET", `/executions/${executionId}?includeData=true`);
  const runData = ex.data?.resultData?.runData ?? {};
  console.log(`Execution ${ex.id} — ${ex.status} (${ex.mode})`);
  const error = ex.data?.resultData?.error;
  if (error) console.log(`Error: ${error.message}${error.node?.name ? ` @ ${error.node.name}` : ""}`);
  for (const [node, runs] of Object.entries(runData)) {
    for (const run of runs) {
      const items = run.data?.main?.flatMap((branch) => branch ?? []) ?? [];
      console.log(`\n■ ${node} — ${run.executionStatus ?? ""} ${items.length} item(s)${run.error ? ` ERROR: ${run.error.message}` : ""}`);
      for (const item of items.slice(0, 3)) {
        console.log(`  ${JSON.stringify(item.json).slice(0, 600)}`);
      }
    }
  }
}

function check() {
  let flagged = 0;
  for (const entry of localWorkflows()) {
    const hits = scanSecrets(entry.data);
    if (hits.length) {
      flagged += 1;
      console.warn(`⚠ ${basename(entry.file)}`);
      for (const hit of hits) console.warn(`    ${hit}`);
    }
  }
  if (flagged) die(`${flagged} workflow file(s) contain secret-like values`, 2);
  console.log("✓ no hardcoded secrets found in n8n/workflows/");
}

function importDir(dir) {
  if (!dir || !existsSync(dir)) die("Usage: import-dir <dir with exported workflow JSON>");
  let flagged = 0;
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
    const data = readJson(join(dir, file));
    for (const workflow of Array.isArray(data) ? data : [data]) {
      if (workflow.isArchived) {
        console.log(`– skipped archived workflow ${workflow.name}`);
        continue;
      }
      if (!isProjectWorkflow(workflow)) {
        console.log(`– skipped non-MeelPrep workflow "${workflow.name}"`);
        continue;
      }
      flagged += saveWorkflow(workflow);
    }
  }
  credentialsManifest();
  if (flagged) process.exitCode = 2;
}

/** Derive the credentials workflows need from node references ({ [type]: { id, name } }). No secrets involved. */
function credentialsManifest() {
  const byId = new Map();
  for (const entry of localWorkflows()) {
    for (const node of entry.data.nodes ?? []) {
      for (const [type, ref] of Object.entries(node.credentials ?? {})) {
        const key = ref.id ?? `${type}:${ref.name}`;
        const cred = byId.get(key) ?? { id: ref.id ?? null, name: ref.name, type, usedBy: [] };
        const usage = `${entry.data.name} › ${node.name}`;
        if (!cred.usedBy.includes(usage)) cred.usedBy.push(usage);
        byId.set(key, cred);
      }
    }
  }
  const creds = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const cred of creds) cred.usedBy.sort();
  writeJson(MANIFEST_FILE, {
    note: "Derived from n8n/workflows/*.json (pnpm n8n manifest). Names/types only; secrets live in n8n. Create missing ones in the n8n UI with the same name.",
    credentials: creds,
  });
  console.log(`✓ ${MANIFEST_FILE.replace(`${REPO_DIR}/`, "")} (${creds.length} credential(s))`);
}

const [command, ...args] = process.argv.slice(2);
const commands = {
  status: () => status(),
  pull: () => pull(args),
  push: () => push(args),
  diff: () => diff(args[0]),
  activate: () => setActive(args[0], true),
  deactivate: () => setActive(args[0], false),
  executions: () => executions(args[0], args[1]),
  execution: () => execution(args[0]),
  check: () => check(),
  "import-dir": () => importDir(args[0]),
  manifest: () => credentialsManifest(),
};

if (!commands[command]) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 22).join("\n").replace(/^\/\/ ?/gm, ""));
  process.exit(command ? 1 : 0);
}

try {
  await commands[command]();
} catch (error) {
  die(error.message);
}
