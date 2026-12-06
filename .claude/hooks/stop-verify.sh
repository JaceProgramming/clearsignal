#!/usr/bin/env bash
# Stop hook. Runs `npm run typecheck` and `npm run lint` before Claude may stop.
# On failure: exit 2 with the tail of the output on stderr, so Claude keeps working and fixes it.
# Clean no-op (exit 0) when:
#   - stop_hook_active is true (already continuing because of this hook: no loops)
#   - not in a git repo, or no package.json (pre-event repo: docs and harness only)
#   - node_modules missing (prints a hint: run npm ci)
#   - no .ts/.tsx change since the last passing run (fingerprint of HEAD + TS diff)
# Tests and build are left to /verify (memory guard, speed).
set -uo pipefail
. "$(dirname "$0")/_lib.sh"

[ "$(json_field '.stop_hook_active')" = "true" ] && exit 0
root="$(repo_root)"; [ -n "$root" ] || exit 0
[ -f "$root/package.json" ] || exit 0
cd "$root" || exit 0
if [ ! -d node_modules ]; then
  echo "stop-verify: skipped, node_modules missing (run: npm ci)." >&2
  exit 0
fi

stamp="$root/.claude/.verify-stamp"
fp="$( { git rev-parse HEAD 2>/dev/null; git diff HEAD -- '*.ts' '*.tsx' 2>/dev/null; git ls-files --others --exclude-standard -- '*.ts' '*.tsx' | xargs -I{} git hash-object {} 2>/dev/null; } | git hash-object --stdin)"
[ -f "$stamp" ] && [ "$(cat "$stamp")" = "$fp" ] && exit 0

out="$(mktemp -t sitn-stop.XXXXXX)"; trap 'rm -f "$out"' EXIT
fail=""
npm run -s typecheck >"$out" 2>&1 || fail="typecheck"
if [ -z "$fail" ]; then npm run -s lint >"$out" 2>&1 || fail="lint"; fi

if [ -n "$fail" ]; then
  {
    echo "stop-verify: 'npm run $fail' failed. Fix these before stopping (last 40 lines):"
    tail -n 40 "$out"
  } >&2
  exit 2
fi
printf '%s' "$fp" >"$stamp"
exit 0
