#!/usr/bin/env bash
# One-shot export of MeelPrep workflows from the local n8n Docker stack into
# n8n/workflows/ (normalized) and rebuild n8n/credentials.manifest.json.
#
# Use when the n8n API is unavailable (stack stopped, no API key). Otherwise prefer
# `pnpm n8n pull`. Works whether the stack is running or stopped. Uses the n8n CLI
# inside the container (it reads DB + encryption key from the stack's own .env).
# Credentials are never exported; the manifest is derived from workflow node refs.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
STACK_DIR="${N8N_STACK_DIR:-$REPO_DIR/n8n/stack}"
COMPOSE=(docker compose -f "$STACK_DIR/compose.yml")

[[ -f "$STACK_DIR/compose.yml" ]] || { echo "✖ No compose.yml in $STACK_DIR (set N8N_STACK_DIR)"; exit 1; }
[[ -f "$STACK_DIR/.env" ]] || { echo "✖ Missing $STACK_DIR/.env (copy env.example and fill it in)"; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [[ -n "$("${COMPOSE[@]}" ps --status running -q n8n 2>/dev/null)" ]]; then
  echo "→ n8n is running: exporting with docker compose exec"
  "${COMPOSE[@]}" exec -T n8n sh -c 'rm -rf /tmp/mp-export && mkdir -p /tmp/mp-export &&
    n8n export:workflow --all --separate --pretty --output=/tmp/mp-export/'
  docker cp "$("${COMPOSE[@]}" ps -q n8n):/tmp/mp-export/." "$TMP/"
  "${COMPOSE[@]}" exec -T n8n rm -rf /tmp/mp-export
else
  echo "→ n8n is stopped: exporting with a one-off container (no other services started)"
  chmod 777 "$TMP"
  "${COMPOSE[@]}" run --rm --no-deps -v "$TMP:/export" n8n \
    export:workflow --all --separate --pretty --output=/export/
fi

node "$REPO_DIR/n8n/scripts/n8n.mjs" import-dir "$TMP" \
  || echo "⚠ Some workflows contain hardcoded secrets (see above). Move them to n8n credentials, re-export, and do not commit until 'pnpm n8n check' passes."
echo "✓ Done. Review with: git -C \"$REPO_DIR\" status n8n/"
