#!/usr/bin/env bash
#
# Template the script with absolute paths, then hand it to ego-browser.
#
# The ego-browser runtime does not inherit your shell environment or working
# directory, so every path and argument is baked into a temporary .mjs file.
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG="${EGOLITE_JIRA_CONFIG:-$ROOT/config.json}"

if [[ $# -lt 1 ]]; then
  echo "usage: ./run.sh scripts/<script>.mjs [args...]" >&2
  exit 64
fi

script="$1"
shift

if [[ "$script" != /* ]]; then
  script="$ROOT/$script"
fi

if [[ "$CONFIG" != /* ]]; then
  CONFIG="$ROOT/$CONFIG"
fi

if [[ ! -f "$script" ]]; then
  echo "script not found: $script" >&2
  exit 66
fi

if [[ ! -f "$CONFIG" ]]; then
  echo "config not found: $CONFIG" >&2
  echo "  cp config.example.json config.json   # real Jira" >&2
  echo "  cp config.lab.json config.json       # local Jira lab" >&2
  exit 66
fi

if ! command -v ego-browser >/dev/null 2>&1; then
  echo "ego-browser not found on PATH." >&2
  echo "Install ego lite from https://lite.ego.app/download and reopen your terminal." >&2
  exit 127
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required to template the script." >&2
  exit 127
fi

args_json="$(python3 -c 'import json, sys; print(json.dumps(sys.argv[1:]))' "$@")"
tmp="$(mktemp "${TMPDIR:-/tmp}/egolite-jira.XXXXXX")"
trap 'rm -f "$tmp"' EXIT

python3 - "$ROOT" "$CONFIG" "$args_json" "$script" "$tmp" <<'PY'
import json
import sys

root, config, args, script, out = sys.argv[1:6]
src = open(script, encoding="utf-8").read()
src = src.replace('"__PROJECT_ROOT__"', json.dumps(root))
src = src.replace('"__CONFIG_PATH__"', json.dumps(config))
src = src.replace("__ARGS_JSON__", args)
open(out, "w", encoding="utf-8").write(src)
PY

ego-browser nodejs < "$tmp"
