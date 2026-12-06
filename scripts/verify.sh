#!/usr/bin/env bash
# Single verification gate: typecheck -> lint -> test -> build (npm scripts, docs/DECISIONS.md section 7).
# Stops at the first failure. Prints PASS/FAIL per step and exits non-zero on failure.
# Pre-event (no package.json): prints SKIP and exits 0.
# Usage: bash scripts/verify.sh [--no-build]
set -uo pipefail
root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root" || exit 1

if [ ! -f package.json ]; then
  echo "verify: SKIP (no package.json yet; pre-event repo holds docs and harness only)"
  exit 0
fi
[ -d node_modules ] || { echo "verify: FAIL (node_modules missing; run npm ci)"; exit 1; }

steps=(typecheck lint test build)
[ "${1:-}" = "--no-build" ] && steps=(typecheck lint test)

log="$(mktemp -t sitn-verify.XXXXXX)"; trap 'rm -f "$log"' EXIT
for s in "${steps[@]}"; do
  start=$(date +%s)
  if [ "$s" = "test" ]; then
    # Vitest exits 1 when there are no test files yet (T+0); that is not a failure here.
    npm run -s test -- --passWithNoTests >"$log" 2>&1; rc=$?
  else
    npm run -s "$s" >"$log" 2>&1; rc=$?
  fi
  secs=$(( $(date +%s) - start ))
  if [ $rc -ne 0 ]; then
    echo "verify: $s FAIL (${secs}s)"
    tail -n 60 "$log"
    echo "verify: FAIL at $s"
    exit 1
  fi
  echo "verify: $s PASS (${secs}s)"
done
echo "verify: PASS (${steps[*]})"
