#!/usr/bin/env node
// Launches n8n-mcp (stdio MCP server: n8n node docs/schemas, workflow validation,
// and workflow management through the n8n API) for coding agents.
//
// Only N8N_API_URL / N8N_API_KEY are read from meelprep/.env.local, so the key never
// has to be written into an MCP client config. Register it (per machine, not versioned):
//   claude mcp add --scope local n8n-mcp -- node n8n/scripts/mcp.mjs
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const N8N_MCP_VERSION = "2.106.0";
const REPO_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const envFile = join(REPO_DIR, ".env.local");
const fromFile = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};

const env = {
  ...process.env,
  N8N_API_URL: process.env.N8N_API_URL || fromFile.N8N_API_URL || "http://localhost:5678/api/v1",
  N8N_API_KEY: process.env.N8N_API_KEY || fromFile.N8N_API_KEY || "",
  MCP_MODE: "stdio",
  LOG_LEVEL: "error",
  DISABLE_CONSOLE_OUTPUT: "true",
  // n8n-mcp telemetry uploads workflow structures and prompt "intent" text by default. Keep project data local.
  N8N_MCP_TELEMETRY_DISABLED: "true",
  // The n8n instance is on localhost; n8n-mcp's default "strict" SSRF mode blocks that
  // for the n8n_* API tools. "moderate" allows localhost, still blocks cloud metadata.
  WEBHOOK_SECURITY_MODE: "moderate",
};
if (!env.N8N_API_KEY) {
  process.stderr.write("n8n-mcp: N8N_API_KEY not set — docs/validation tools work, workflow management tools won't.\n");
}

const child = spawn("pnpm", ["--silent", "dlx", `n8n-mcp@${N8N_MCP_VERSION}`], {
  cwd: REPO_DIR,
  env,
  stdio: "inherit",
});
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
