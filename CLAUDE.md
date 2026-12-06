# ClearSignal

Hackathon project (event day: 2026-12-06, submission by 15:45). **Current plan: `docs/ROUND3.md`** (one-button screen, 8 rules, auto-block + alert email, owner password); it wins over ROUND2 and the UI rules where they differ. Coordinating session is `signal-in-the-noise-2c`. A dashboard that turns a flood of logs into one attack story: a TypeScript rule engine (Stage 1) drops about 99% of noise, and only the correlated chain goes to Gemini 3.1 Flash-Lite (Stage 2, live only in local dev). For SME IT teams and solo devs without a SOC. Single Next.js App Router + Tailwind v4 + TypeScript repo on Cloudflare Workers via vinext, in-memory state, synthetic data only.

## Read first
| Doc | What it holds |
|---|---|
| `docs/DECISIONS.md` | Locked decisions D1-D17, folder layout, file ownership (§6), npm scripts, T+0 runbook (§8). Wins over every other doc. |
| `docs/CONTRACT.md` | The data contract that becomes `src/types.ts` |
| `docs/SPEC.md` | Acceptance criteria per module, H1-H3, submission |
| `docs/DETECTION.md` | Rules R1-R5, thresholds, exact expected counts, economics method |
| `docs/DESIGN.md` | Layout, tokens, component states |
| `docs/PLAN.md` | Minute-by-minute plan per lane |
| `docs/DEMO.md` | 4-minute demo script and deck |
Path-scoped rules for code are in `.claude/rules/` (engine, ui); they load with the files they cover.

## Before T+0 there is no code
Until the event starts, the repo holds only instructions and guides: no `package.json`, no `src/**`. The first step on the day is the T+0 runbook in DECISIONS §8, run by `main`. Do not scaffold or install before then.

## Commands (after T+0)
- `npm run dev` (port from `PORT`: engine 3000, ui 3001, respond 3002)
- `npm run typecheck` / `npm run lint` / `npm test` / `npm run build`
- `/verify` runs typecheck, lint, test and build. Run it before every commit you intend to merge.

## Lanes and ownership
- Coding lanes are `engine`, `ui` and `respond`, each in its own worktree. Your lane is your branch name.
- Touch only the files your branch owns (DECISIONS §6). This is enforced by `.claude/ownership.json` through a hook. If you need a change in another lane's file, ask the coordinating session (`signal-in-the-noise-bf`); don't work around the hook.
- New dependencies are installed only on `main`; lanes then merge `main`.
- Merges into `main` are done by the coordinating session at the sync points (T+35, T+60, and the last merge by T+100), never by a lane.

## Hard rules
1. `src/types.ts` is locked. Import types only from `@/types`. Propose contract changes to the coordinating session; the user unlocks.
2. Stage 1 (`src/engine`) is pure and deterministic: no I/O, no `Date.now()`, no randomness. Rules use `LogEvent.ts`, never the wall clock.
3. Every number on screen is computed (D1). Never hardcode counts, percentages, timings, prices or costs. Timings come from `performance.now()`.
4. The LLM only ever sees chain steps and their flagged events, never the raw log set. With 0 chains, it is not called.
5. Stage 2 must always resolve: 4 s timeout, then cached fallback. Cached is the default demo path, and the `live` / `cached` label is always shown.
6. `/api/analyze` is stateless. Containment, audit and the 403 stream live in client state (D6). Round 3: it may send one admin alert email per request (Resend), and only when the owner password matches.
7. Synthetic data only, with documentation IP ranges (DETECTION §1). No real names, keys or hosts.
8. Out of scope: auth, a database, extra pages or routes beyond `/` and `/api/analyze`.
9. Refer to secret and env files only generically ("the local env file"). Never name them in commands; a machine guard blocks it. Secrets are `GEMINI_API_KEY`, `RESEND_API_KEY`, `ALERT_EMAIL_TO`, `OWNER_PASSWORD` (optional `ALERT_EMAIL_FROM`). The user sets them, locally and (user decision 2026-12-06, replaces D15) on the Cloudflare Worker. Live AI and email run only when the request carries the owner password; every other visitor gets the cached fallback and no email. Never commit, log or return any of these values, including the admin address.
10. Cloudflare login (`npx cf auth login`), secrets and production deploys are user actions (`docs/DEPLOY.md`). Claude runs `deploy:preview` only when asked (D14).

11. Touch ONLY ClearSignal (user rule, 2026-12-06; renamed from Signal in the Noise the same day: repo `JaceProgramming/clearsignal`, folder `clearsignal`, and the live Worker became `clearsignal` the same day; the old Worker `signal-in-the-noise` stays up, untouched). Never modify, deploy, delete or reconfigure any other repo, folder, Cloudflare resource or already-published site. The Cloudflare account holds production Workers; the only names this project may use are `clearsignal`, `signal-in-the-noise` (old URL, kept running, do not delete) and `signal-in-the-noise-demo`.

## Machine guards (do not change)
- A guard blocks commands and reads that mention env or secret files, `.git/` paths, or the bare word `env`. Rephrase; don't try to bypass it.
- A memory guard may deny `npm run dev`, `npm test`, `npm run build`, `vitest` or `tsc`. If a command is denied, report it and wait. Do not retry in a loop or try an equivalent command. Prefer one shared dev server and stagger `/verify` runs.

## How to work
- Start each task from your lane's section in `docs/SPEC.md` and `docs/PLAN.md`.
- engine and respond write tests first; DETECTION.md's expected numbers are the test oracle.
- ui builds against `src/mocks` until the T+35 sync, then switches to `/api/analyze`.
- Small commits with clear messages, on your lane branch. Push after each green `/verify`.
- Feature freeze at T+105. After it, only blocker fixes, and only on `main`.

## Definition of done
The SPEC checkbox is satisfied, `/verify` is green, and it works on the deployed URL (after T+60).
