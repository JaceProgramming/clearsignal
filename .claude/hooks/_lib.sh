#!/usr/bin/env bash
# Shared helpers for the project hooks. Sourced, never run directly.
# Every hook fails OPEN (exit 0) when its own inputs are missing, so a broken
# helper never stalls a session; the guarded cases are covered by scripts/test-hooks.sh.

HOOK_INPUT="$(cat || true)"

json_field() { printf '%s' "$HOOK_INPUT" | jq -r "$1 // empty" 2>/dev/null; }

# Session working directory -> repo root (empty if not in a git repo).
hook_cwd() { local c; c="$(json_field '.cwd')"; printf '%s' "${c:-$PWD}"; }
repo_root() { git -C "$(hook_cwd)" rev-parse --show-toplevel 2>/dev/null; }

# Branch override exists only for scripts/test-hooks.sh.
current_branch() { printf '%s' "${SITN_TEST_BRANCH:-$(git -C "$(hook_cwd)" branch --show-current 2>/dev/null)}"; }

# Absolute, symlink-free path for a file that may not exist yet ('.' and '..' resolved).
abs_path() {
  local p="$1" seg out="" d b
  case "$p" in /*) ;; *) p="$(hook_cwd)/$p" ;; esac
  local IFS=/
  for seg in $p; do
    case "$seg" in ''|.) ;; ..) out="${out%/*}" ;; *) out="$out/$seg" ;; esac
  done
  unset IFS
  p="${out:-/}"
  d="$(dirname "$p")"; b="$(basename "$p")"
  while [ ! -d "$d" ]; do b="$(basename "$d")/$b"; d="$(dirname "$d")"; done
  printf '%s/%s' "$(cd "$d" && pwd -P)" "$b"
}

# Repo-relative path of $1, or empty if it lies outside the repo root $2.
rel_to_root() {
  local a r; a="$(abs_path "$1")"; r="$(cd "$2" && pwd -P)"
  case "$a" in "$r"/*) printf '%s' "${a#"$r"/}" ;; *) printf '' ;; esac
}

# Print a note Claude sees without blocking the tool call.
note() {
  jq -n --arg c "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",additionalContext:$c}}'
}

block() { echo "$1" >&2; exit 2; }
