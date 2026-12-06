#!/usr/bin/env bash
# PreToolUse, matcher Write|Edit|MultiEdit|NotebookEdit.
# Blocks (exit 2) an edit to a repo file the current branch does not own.
# Ownership table: .claude/ownership.json (= docs/DECISIONS.md section 6).
#   - main (unguarded): allowed, with a warning note.
#   - branch not in the table (detached, ad hoc): allowed, with a warning note.
#   - file outside this repo: allowed, unless it is inside another worktree of this repo.
set -uo pipefail
. "$(dirname "$0")/_lib.sh"

command -v jq >/dev/null 2>&1 || exit 0
file="$(json_field '.tool_input.file_path // .tool_input.notebook_path')"
[ -n "$file" ] || exit 0
root="$(repo_root)"; [ -n "$root" ] || exit 0
map="$root/.claude/ownership.json"; [ -f "$map" ] || exit 0

rel="$(rel_to_root "$file" "$root")"
if [ -z "$rel" ]; then
  # Outside this worktree: block only if it is inside a sibling worktree.
  a="$(abs_path "$file")"
  while IFS= read -r wt; do
    wt="$(cd "$wt" 2>/dev/null && pwd -P)" || continue
    case "$a" in "$wt"/*) block "ownership-guard: $a is in another worktree ($wt). Edit only files in your own worktree ($root)." ;; esac
  done < <(git -C "$root" worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
  exit 0
fi

branch="$(current_branch)"
owner_of() {
  local f="$1" o pat
  while IFS=$'\t' read -r o pat; do
    # shellcheck disable=SC2053
    [[ "$f" == $pat ]] && { printf '%s' "$o"; return; }
  done < <(jq -r '.owners | to_entries[] | .key as $o | .value[] | "\($o)\t\(.)"' "$map")
}
owner="$(owner_of "$rel")"

if jq -e --arg b "$branch" '.unguarded | index($b)' "$map" >/dev/null; then
  [ -n "$owner" ] && [ "$owner" != "$branch" ] && \
    note "ownership-guard: on '$branch' (unguarded). '$rel' belongs to '$owner'; integration fixes only, keep them minimal."
  exit 0
fi

if ! jq -e --arg b "$branch" '.owners | has($b)' "$map" >/dev/null; then
  note "ownership-guard: branch '${branch:-detached}' is not in .claude/ownership.json, so nothing is enforced here."
  exit 0
fi

[ "$owner" = "$branch" ] && exit 0
if [ -n "$owner" ]; then
  block "ownership-guard: branch '$branch' does not own '$rel' (owner: '$owner', see docs/DECISIONS.md section 6). Ask the coordinating session (signal-in-the-noise-bf) to route this change to '$owner'."
fi
block "ownership-guard: '$rel' has no owner in docs/DECISIONS.md section 6, so branch '$branch' may not create or edit it. Put the code under your own folders, or ask the coordinating session (signal-in-the-noise-bf) to assign the path."
