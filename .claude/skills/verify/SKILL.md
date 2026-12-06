---
name: verify
description: Run the project's verification gate (typecheck, lint, test, build) and report PASS/FAIL per step. Use before saying a task is done, before committing, before merging, and whenever the user types /verify.
---

# /verify

Run, from the repo root:

```
bash scripts/verify.sh
```

Add `--no-build` only when the user asks for a quick check; a full pass includes the production build (`vite build` through vinext, output in `.cloudflare/output`).

What it does: `npm run typecheck` -> `npm run lint` -> `npm run test` (with `--passWithNoTests`) -> `npm run build`, stopping at the first failure and printing the last lines of that step's output. Without a `package.json` (pre-event repo) it prints SKIP and exits 0.

Report back as a short table: step, PASS/FAIL, seconds. On FAIL, fix the cause in files your branch owns and run it again. If the failure is in a file owned by another lane (see `docs/DECISIONS.md` section 6), do not edit it: report the file and error to the coordinating session.

Memory guard: this machine may deny `verify.sh` or `npm run build` when memory is low. If the tool call is denied, tell the user and wait; do not retry in a loop, and do not route around it by running the steps one by one.
