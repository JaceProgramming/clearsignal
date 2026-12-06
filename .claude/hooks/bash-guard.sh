#!/usr/bin/env bash
# PreToolUse, matcher Bash. Two shell-side gaps the Write/Edit hooks cannot see:
#  1. Writing src/types.ts through the shell (>, tee, sed -i, mv, cp, rm, git checkout/restore)
#     while it is locked (same rule as lock-types.sh).
#  2. Adding, removing or upgrading a dependency on any branch except main
#     (docs/DECISIONS.md section 6: new dependencies are installed only on main).
#     `npm ci` and a bare `npm install` (restore from the lockfile) stay allowed.
# Exit 2 blocks; anything else passes. No-op outside a git repo.
set -uo pipefail
. "$(dirname "$0")/_lib.sh"

command -v jq >/dev/null 2>&1 || exit 0
cmd="$(json_field '.tool_input.command')"
[ -n "$cmd" ] || exit 0
root="$(repo_root)"; [ -n "$root" ] || exit 0

# 1. types.ts writes through the shell
writes_types='>[[:space:]]*[^[:space:];&|]*src/types\.ts|(\btee\b|sed[[:space:]]+(-[a-zA-Z]*[[:space:]]+)*-i|perl[[:space:]]+-[a-z]*i|\bmv\b|\bcp\b|\brm\b|\btruncate\b|git[[:space:]]+(checkout|restore|rm|mv))[^;&|]*src/types\.ts'
if printf '%s' "$cmd" | grep -Eq "$writes_types" \
  && git -C "$root" cat-file -e HEAD:src/types.ts 2>/dev/null \
  && [ ! -f "$root/.claude/types.unlock" ]; then
  block "bash-guard: this command would change the locked src/types.ts. Propose the change to the coordinating session (signal-in-the-noise-bf); only the user can unlock it."
fi

# 2. dependency changes off main. A command that starts with `cd <dir>` to a place outside
#    this repo (a scratch scaffold, another project) is not this repo's business.
branch="$(current_branch)"
target_dir="$(printf '%s' "$cmd" | sed -nE 's/^[[:space:]]*cd[[:space:]]+("([^"]+)"|([^[:space:];&|]+)).*/\2\3/p')"
outside=""
if [ -n "$target_dir" ]; then
  target_dir="${target_dir/#\~/$HOME}"
  [ -d "$target_dir" ] && [ -z "$(rel_to_root "$target_dir/x" "$root")" ] && outside=1
fi
if [ "$branch" != "main" ] && [ -z "$outside" ]; then
  verbs='i|in|ins|install|add|isntall|un|uninstall|remove|rm|r|unlink|update|up|upgrade'
  if printf '%s' "$cmd" | grep -Eq "(^|[;&|(\`[:space:]])npm[[:space:]]+($verbs)([[:space:]]+-[^[:space:]]+)*[[:space:]]+[^-[:space:];&|]" \
    || printf '%s' "$cmd" | grep -Eq "(^|[;&|(\`[:space:]])npm[[:space:]]+(un|uninstall|remove|rm|r|update|up|upgrade)([[:space:]]|$)" \
    || printf '%s' "$cmd" | grep -Eq '(^|[;&|(`[:space:]])(pnpm|yarn|bun)[[:space:]]+(add|install|i|remove|up|upgrade)\b'; then
    block "bash-guard: dependencies change only on main (docs/DECISIONS.md section 6). On '$branch', ask the coordinating session (signal-in-the-noise-bf) to add it on main, then merge main. 'npm ci' is allowed."
  fi
fi

# 3. Cloudflare user actions (D14): secrets, login and production deploys are typed by the user.
#    Allowed for Claude: --dry-run validation, whoami, and preview deploys when the user asks
#    (settings.json makes those ask first).
b='(^|[;&|(`[:space:]])'
if printf '%s' "$cmd" | grep -Eq "${b}(npx[[:space:]]+)?(wrangler[[:space:]]+(versions[[:space:]]+)?secret|cf[[:space:]]+workers[[:space:]]+secrets?)([[:space:]]|$)"; then
  block "bash-guard: Workers secrets are set by the user only (Cloudflare dashboard, or a command the user types). See docs/DEPLOY.md."
fi
if printf '%s' "$cmd" | grep -Eq "${b}(npx[[:space:]]+)?(wrangler|cf)[[:space:]]+(auth[[:space:]]+)?(login|logout)([[:space:]]|$)"; then
  block "bash-guard: Cloudflare login is a user action. Ask the user to run it (type: ! npx cf auth login)."
fi
deploy="${b}((npx[[:space:]]+)?(vinext-cloudflare|wrangler)[[:space:]]+deploy|(npx[[:space:]]+)?wrangler[[:space:]]+versions[[:space:]]+deploy|npm[[:space:]]+run[[:space:]]+deploy)([[:space:]]|$)"
if printf '%s' "$cmd" | grep -Eq "$deploy" \
  && ! printf '%s' "$cmd" | grep -Eq -- '--dry-run|--preview|--env[[:space:]=]+preview|npm[[:space:]]+run[[:space:]]+deploy:preview'; then
  block "bash-guard: production deploys are a user action (D14). Validate with 'npx vinext-cloudflare deploy --dry-run'; a preview deploy (npm run deploy:preview) only when the user asks."
fi
exit 0
