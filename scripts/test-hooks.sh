#!/usr/bin/env bash
# Table-driven tests for .claude/hooks/*.sh: pipe a fake hook payload in, assert the exit code.
# Ownership cases run against this repo (branch forced with SITN_TEST_BRANCH).
# Lock cases use a throwaway git repo in a temp dir that has a committed src/types.ts.
# Usage: bash scripts/test-hooks.sh     (exit 0 = all pass)
set -uo pipefail
root="$(git rev-parse --show-toplevel)"
H="$root/.claude/hooks"
pass=0; fail=0

payload() { # tool file|command cwd
  jq -n --arg t "$1" --arg v "$2" --arg c "$3" \
    'if $t == "Bash" then {tool_name:$t, tool_input:{command:$v}, cwd:$c}
     else {tool_name:$t, tool_input:{file_path:$v}, cwd:$c} end'
}
check() { # name expected hook tool value cwd [branch]
  local name="$1" want="$2" hook="$3" tool="$4" val="$5" cwd="$6" br="${7:-}" got
  payload "$tool" "$val" "$cwd" | SITN_TEST_BRANCH="$br" bash "$H/$hook" >/dev/null 2>&1; got=$?
  if [ "$got" = "$want" ]; then pass=$((pass+1)); printf 'PASS  %-58s exit %s\n' "$name" "$got"
  else fail=$((fail+1)); printf 'FAIL  %-58s exit %s, want %s\n' "$name" "$got" "$want"; fi
}

G=ownership-guard.sh
# own files
check "engine edits src/engine/rules.ts"             0 $G Edit  "$root/src/engine/rules.ts" "$root" engine
check "engine edits src/app/api/analyze/route.ts"    0 $G Write "$root/src/app/api/analyze/route.ts" "$root" engine
check "ui edits src/app/page.tsx"                    0 $G Edit  "$root/src/app/page.tsx" "$root" ui
check "ui edits src/components/a/b.tsx (nested)"     0 $G Write "$root/src/components/a/b.tsx" "$root" ui
check "respond edits tests/respond/x.test.ts"        0 $G Write "$root/tests/respond/x.test.ts" "$root" respond
check "harness edits .claude/hooks/x.sh"             0 $G Edit  "$root/.claude/hooks/x.sh" "$root" harness
check "harness edits the env example file"           0 $G Edit  "$root/.env.example" "$root" harness
check "claude-md edits CLAUDE.md"                    0 $G Write "$root/CLAUDE.md" "$root" claude-md
check "design edits docs/design/mock.html"           0 $G Write "$root/docs/design/mock.html" "$root" design
check "relative path resolves (engine, src/data/x)"  0 $G Write "src/data/x.json" "$root" engine
# foreign files
check "ui edits src/engine/rules.ts"                 2 $G Edit  "$root/src/engine/rules.ts" "$root" ui
check "engine edits src/app/page.tsx"                2 $G Edit  "$root/src/app/page.tsx" "$root" engine
check "respond edits src/app/api/analyze/route.ts"   2 $G Edit  "$root/src/app/api/analyze/route.ts" "$root" respond
check "engine edits package.json (main-owned)"       2 $G Edit  "$root/package.json" "$root" engine
check "ui edits src/types.ts (main-owned)"           2 $G Edit  "$root/src/types.ts" "$root" ui
check "design edits CLAUDE.md"                       2 $G Edit  "$root/CLAUDE.md" "$root" design
check "claude-md edits .claude/settings.json"        2 $G Edit  "$root/.claude/settings.json" "$root" claude-md
check "claude-md edits docs/DECISIONS.md"            2 $G Edit  "$root/docs/DECISIONS.md" "$root" claude-md
check "engine creates unowned src/lib/util.ts"       2 $G Write "$root/src/lib/util.ts" "$root" engine
check "path traversal src/engine/../app/page.tsx"    2 $G Edit  "$root/src/engine/../app/page.tsx" "$root" engine
# unguarded / outside
check "main edits src/engine/rules.ts (warn only)"   0 $G Edit  "$root/src/engine/rules.ts" "$root" main
check "unknown branch edits anything (warn only)"    0 $G Edit  "$root/src/engine/rules.ts" "$root" feature-x
check "file outside the repo (scratch dir)"          0 $G Write "/tmp/sitn-scratch/x.ts" "$root" ui
check "non-file payload passes"                      0 $G Bash  "ls" "$root" ui
# sibling worktree (only if one exists)
sib="$(git worktree list --porcelain | sed -n 's/^worktree //p' | grep -vx "$root" | head -1)"
[ -n "$sib" ] && check "edit inside a sibling worktree"   2 $G Edit "$sib/docs/x.md" "$root" harness

# lock-types and bash-guard in a temp repo with a committed src/types.ts
tmp="$(mktemp -d -t sitn-hooktest.XXXXXX)"; trap 'rm -rf "$tmp"' EXIT
git -C "$tmp" init -q -b main && mkdir -p "$tmp/src"
check "types.ts creatable before first commit"       0 lock-types.sh Write "$tmp/src/types.ts" "$tmp"
echo 'export {}' >"$tmp/src/types.ts"
git -C "$tmp" add -A && git -C "$tmp" -c user.name=t -c user.email=t@t commit -qm init
L=lock-types.sh
check "Edit committed src/types.ts -> blocked"       2 $L Edit  "$tmp/src/types.ts" "$tmp"
check "Write committed src/types.ts -> blocked"      2 $L Write "$tmp/src/types.ts" "$tmp"
check "Edit another file -> allowed"                 0 $L Edit  "$tmp/src/other.ts" "$tmp"
B=bash-guard.sh
check "bash: echo > src/types.ts -> blocked"         2 $B Bash  "echo x > src/types.ts" "$tmp" main
check "bash: sed -i src/types.ts -> blocked"         2 $B Bash  "sed -i '' s/a/b/ src/types.ts" "$tmp" main
check "bash: git checkout -- src/types.ts -> blocked" 2 $B Bash "git checkout -- src/types.ts" "$tmp" main
check "bash: cat src/types.ts -> allowed"            0 $B Bash  "cat src/types.ts" "$tmp" main
check "bash: grep in src/types.ts -> allowed"        0 $B Bash  "grep -n LogEvent src/types.ts" "$tmp" main
check "bash: grep types.ts 2>/dev/null -> allowed"   0 $B Bash  "grep -n X src/types.ts 2>/dev/null | head" "$tmp" main
check "bash: cat src/types.ts | tee out.txt -> allowed" 0 $B Bash "cat src/types.ts | tee /tmp/out.txt" "$tmp" main
check "bash: cp other.ts src/types.ts -> blocked"    2 $B Bash  "cp /tmp/other.ts src/types.ts" "$tmp" main
mkdir -p "$tmp/.claude" && touch "$tmp/.claude/types.unlock"
check "Edit types.ts with unlock file -> allowed"    0 $L Edit  "$tmp/src/types.ts" "$tmp"
check "bash: write types.ts with unlock -> allowed"  0 $B Bash  "echo x > src/types.ts" "$tmp" main
rm -f "$tmp/.claude/types.unlock"
check "bash: npm i zod on engine -> blocked"         2 $B Bash  "npm i zod" "$tmp" engine
check "bash: npm install -D vitest on ui -> blocked" 2 $B Bash  "npm install -D vitest" "$tmp" ui
check "bash: npm uninstall x on respond -> blocked"  2 $B Bash  "npm uninstall x" "$tmp" respond
check "bash: pnpm add x on ui -> blocked"            2 $B Bash  "pnpm add x" "$tmp" ui
check "bash: npm ci on engine -> allowed"            0 $B Bash  "npm ci" "$tmp" engine
check "bash: bare npm install on ui -> allowed"      0 $B Bash  "npm install" "$tmp" ui
check "bash: npm run dev on ui -> allowed"           0 $B Bash  "npm run dev" "$tmp" ui
check "bash: npm i zod on main -> allowed"           0 $B Bash  "npm i zod" "$tmp" main
check "bash: cd <outside dir> && npm i zod -> allowed" 0 $B Bash "cd \"$tmp\" && npm i zod" "$root" ui
check "bash: cd src && npm i zod (inside) -> blocked" 2 $B Bash "cd $root/scripts && npm i zod" "$root" ui

# Cloudflare user actions
check "cf: vinext-cloudflare deploy --dry-run -> allowed" 0 $B Bash "npx vinext-cloudflare deploy --dry-run" "$tmp" engine
check "cf: npm run deploy:preview -> allowed (asks)"  0 $B Bash  "npm run deploy:preview" "$tmp" main
check "cf: vinext-cloudflare deploy --preview -> allowed" 0 $B Bash "npx vinext-cloudflare deploy --preview" "$tmp" main
check "cf: npx cf auth whoami -> allowed"            0 $B Bash  "npx cf auth whoami" "$tmp" main
check "cf: npx wrangler whoami -> allowed"           0 $B Bash  "npx wrangler whoami" "$tmp" main
check "cf: npx wrangler deploy --dry-run -> allowed" 0 $B Bash  "npx wrangler deploy --dry-run" "$tmp" design
check "cf: vinext-cloudflare deploy (prod) -> blocked" 2 $B Bash "npx vinext-cloudflare deploy" "$tmp" main
check "cf: npm run deploy (prod) -> blocked"         2 $B Bash  "npm run deploy" "$tmp" main
check "cf: npx wrangler deploy (prod) -> blocked"    2 $B Bash  "npx wrangler deploy" "$tmp" design
check "cf: wrangler versions upload (preview) -> allowed" 0 $B Bash "npx wrangler versions upload" "$tmp" design
check "cf: wrangler versions deploy (prod) -> blocked" 2 $B Bash "npx wrangler versions deploy" "$tmp" design
check "cf: wrangler secret put -> blocked"           2 $B Bash  "npx wrangler secret put ANTHROPIC_API_KEY" "$tmp" main
check "cf: cf workers secrets update -> blocked"     2 $B Bash  "npx cf workers secrets update" "$tmp" main
check "cf: wrangler login -> blocked"                2 $B Bash  "npx wrangler login" "$tmp" main
check "cf: cf auth login -> blocked"                 2 $B Bash  "npx cf auth login" "$tmp" main

# stop-verify no-ops
S=stop-verify.sh
nopkg="$(jq -n --arg c "$root" '{hook_event_name:"Stop",stop_hook_active:false,cwd:$c}')"
printf '%s' "$nopkg" | bash "$H/$S" >/dev/null 2>&1; got=$?
[ ! -f "$root/package.json" ] && { [ $got = 0 ] && { pass=$((pass+1)); echo "PASS  stop-verify no-op without package.json                       exit 0"; } || { fail=$((fail+1)); echo "FAIL  stop-verify no-op without package.json exit $got"; }; }
active="$(jq -n --arg c "$root" '{hook_event_name:"Stop",stop_hook_active:true,cwd:$c}')"
printf '%s' "$active" | bash "$H/$S" >/dev/null 2>&1; got=$?
[ $got = 0 ] && { pass=$((pass+1)); echo "PASS  stop-verify no-op when stop_hook_active                       exit 0"; } || { fail=$((fail+1)); echo "FAIL  stop-verify stop_hook_active exit $got"; }

echo "----"; echo "hooks: $pass passed, $fail failed"
[ $fail -eq 0 ]
