#!/usr/bin/env bash
# PreToolUse, matcher Write|Edit|MultiEdit.
# src/types.ts is the frozen contract (docs/CONTRACT.md). Once it is committed
# (HEAD:src/types.ts exists) every edit is blocked with exit 2, on every branch,
# until the user creates the unlock file:  touch .claude/types.unlock
# Before the first commit (T+0 paste on main) the file can be created and edited freely.
set -uo pipefail
. "$(dirname "$0")/_lib.sh"

command -v jq >/dev/null 2>&1 || exit 0
file="$(json_field '.tool_input.file_path')"
[ -n "$file" ] || exit 0
root="$(repo_root)"; [ -n "$root" ] || exit 0
[ "$(rel_to_root "$file" "$root")" = "src/types.ts" ] || exit 0

git -C "$root" cat-file -e HEAD:src/types.ts 2>/dev/null || exit 0
[ -f "$root/.claude/types.unlock" ] && exit 0

block "lock-types: src/types.ts is the locked contract (docs/CONTRACT.md). Do not edit it. Propose the change to the coordinating session (signal-in-the-noise-bf); only the user can unlock it (touch .claude/types.unlock, remove it after the change)."
