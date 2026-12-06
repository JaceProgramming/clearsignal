#!/usr/bin/env bash
# Create (or refresh) a coding worktree for one lane and make it runnable.
# Usage, from any checkout of the repo:  bash scripts/setup-worktree.sh <engine|ui|respond> [base]
#   base defaults to main (it must already contain package.json, i.e. after the T+0 scaffold commit).
# What it does:
#   1. git worktree add <main-checkout>-<lane> on branch <lane> (created from base if new; reused if present)
#   2. npm ci (npm install if there is no lockfile)
#   3. copies the local env file from the main checkout if one exists there (optional, D15:
#      the API key normally comes from `export ANTHROPIC_API_KEY=...` in the shell)
#   4. pins the dev port (engine 3000, ui 3001, respond 3002) by writing PORT into the new
#      worktree's gitignored .claude/settings.local.json, so `npm run dev` there uses it
# Idempotent: re-running only refreshes dependencies and the port.
set -euo pipefail

lane="${1:-}"; base="${2:-main}"
case "$lane" in
  engine) port=3000 ;; ui) port=3001 ;; respond) port=3002 ;;
  *) echo "usage: bash scripts/setup-worktree.sh <engine|ui|respond> [base]" >&2; exit 64 ;;
esac

# The first entry of `git worktree list` is always the main checkout.
main_wt="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
[ -n "$main_wt" ] || { echo "setup-worktree: not inside a git repo" >&2; exit 1; }
target="${main_wt}-${lane}"

git -C "$main_wt" cat-file -e "${base}:package.json" 2>/dev/null || {
  echo "setup-worktree: '$base' has no package.json yet. Run the T+0 scaffold (docs/DECISIONS.md section 8) and commit it first." >&2
  exit 1
}

if git -C "$main_wt" worktree list --porcelain | grep -qx "worktree $target"; then
  echo "setup-worktree: reusing $target"
elif git -C "$main_wt" show-ref --verify --quiet "refs/heads/$lane"; then
  git -C "$main_wt" worktree add "$target" "$lane"
else
  git -C "$main_wt" worktree add -b "$lane" "$target" "$base"
fi

cd "$target"
if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

local_env=".env.local"
if [ -f "$main_wt/$local_env" ] && [ ! -f "$target/$local_env" ]; then
  cp "$main_wt/$local_env" "$target/$local_env"
  echo "setup-worktree: copied the local env file from the main checkout"
else
  echo "setup-worktree: no local env file copied (optional; use export ANTHROPIC_API_KEY=... instead)"
fi

mkdir -p .claude
sl=".claude/settings.local.json"
if [ -f "$sl" ]; then
  tmp="$(mktemp)"; jq --arg p "$port" '.env = ((.env // {}) + {PORT: $p})' "$sl" >"$tmp" && mv "$tmp" "$sl"
else
  jq -n --arg p "$port" '{env: {PORT: $p}}' >"$sl"
fi

cat <<EOF

setup-worktree: ready
  lane:     $lane (branch $lane)
  path:     $target
  dev port: $port  (Claude sessions started there get PORT=$port; in your own shell: export PORT=$port)
next: cd "$target" && claude      # then: npm run dev  ->  http://localhost:$port
EOF
