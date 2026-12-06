# Decisions (locked)

Source of truth for every session. If another doc disagrees with this file, this file wins; raise the conflict with the coordinating session (`signal-in-the-noise-bf`) instead of picking a side.

## 1. Pre-event rule
- Allowed before the event: instructions and guides only. That means `CLAUDE.md`, `docs/**`, `.claude/**` (settings, hooks, rules, skills), `scripts/**`, `.gitignore`, the env example file, `README.md` skeleton.
- Not allowed before the event: application code. No Next.js scaffold, no `package.json`, no `src/**` in the repo.
- The data contract is therefore written as a document (`docs/CONTRACT.md`) and pasted into `src/types.ts` at T+0.
- Harness testing that needs a real Next.js project uses a throwaway scaffold outside the repo (scratch directory, never committed).

## 2. Product decisions
| # | Topic | Decision |
|---|---|---|
| D1 | Numbers | Every number on screen is computed by the engine, never hardcoded. Scenario A: 1,240 raw -> 16 flagged (98.7% dropped) -> 1 chain of 3 steps; the 3 step summaries are what Stage 2 receives. Exact counts per scenario live in `docs/DETECTION.md` and are asserted by unit tests. |
| D2 | Toggles | "Hide Noise" and "Raw vs Signal" are one control: a `Raw | Signal` segmented control on the log feed. |
| D3 | Third coding session | `respond`: Stage 2 AI + cached fallback, remediation generators (Nginx/WAF rule, revoke command, Markdown report), economics calculation, post-containment attacker stream. |
| D4 | AI at the venue | Cached fallback is the default demo path. Live call to `gemini-3.1-flash-lite` when an API key is present, 4 s timeout, then cache. A small `live` / `cached` label is always shown. Changed 2026-12-06 (user): the key is local only, so the deployed demo is always cached and live runs only on `npm run dev`. |
| D5 | Economics badge | Computed from real counts (events sent with vs without filter) x a token estimate x the current `gemini-3.1-flash-lite` paid-tier price, labelled "est.". The price constant and its source date are written in `docs/DETECTION.md` (Google AI Studio pricing page, read 2026-12-06). No invented figures. |
| D6 | State | `/api/analyze` is stateless. Containment status, audit log and the 403 stream are client-side state (Workers isolates do not share memory). |
| D7 | Upload | Parsed in the browser, 2 MB cap. JSON array of `LogEvent` or CSV with header `ts,ip,user,method,path,status,bytes,ua` plus optional `apiKey,role,sessionId`. Bad file -> inline one-line error, no crash. |
| D8 | Simulate button | Label follows the scenario: "Simulate Attack" for the two attack datasets, "Run Stress Test" for Normal Traffic. Always replays the selected dataset. |
| D9 | Chains | Storyboard renders N steps (1..6), not a fixed 3. Multiple chains: list them; funnel shows "N chains". No chain: all-clear state. |
| D10 | 403 stream | After Contain, `respond` generates attacker requests at 1 per 800 ms for 15 s; the UI renders them as `403 BLOCKED` while other traffic stays `200`. |
| D11 | Tailwind | Tailwind v4 (`@theme` tokens in `src/app/globals.css`). Design defines tokens in `docs/DESIGN.md`; `ui` copies them into `globals.css` at T+0. |
| D12 | Kiro | Not required. Credited in the README only if used. Claude Code, the vinext starter template and all libraries are always credited. |
| D13 | Deck and video | Not part of the 120-min coding window. Done after feature freeze: one YouTube recording (also the backup video), 6-slide deck. |
| D14 | Hosting | Cloudflare, not Vercel (user decision 2026-12-06). The event app is Next.js App Router run on Cloudflare Workers via **vinext** (Cloudflare's default for new Next.js projects). Fallback: OpenNext for Cloudflare, only if the Step 2 dry-run shows vinext cannot run the app. vinext deploys with `vinext-cloudflare` and `cloudflare.config.ts`, not wrangler. The live API key is set as a Workers secret by the user (Cloudflare dashboard). Login (`npx cf auth login`) and production deploys are user actions; Claude may run preview deploys only when asked. First deploy at the T+60 sync, not at the end. |
| D15 | API key locally | Not needed: the cached fallback is the default (D4). For a live local test the user puts `GEMINI_API_KEY` in the local env file (or exports it in the shell) before `npm run dev`. The key is declared only in dev mode in `cloudflare.config.ts` and is never set on Cloudflare (`docs/DEPLOY.md`). |
| D17 | Stage 1 timing | On Workers the clock does not advance during pure CPU work, so a server-side `performance.now()` around detect reads ~0 ms. The displayed `stage1Ms` is measured in the browser: the UI re-runs the pure `detect` (same events, same result) and times it. The server still returns `stage1Ms` but the UI does not display it. `stage2Ms` is measured on the server around the AI call (I/O advances the clock). |
| D16 | Pre-event UI/UX demo | A standalone clickable prototype in `docs/design/prototype/` (plain HTML/CSS/JS, fake data, no build step, not imported by the app). It shows the full demo path: Simulate -> funnel collapse -> storyboard -> Contain -> 403 stream -> Run Stress Test all-clear. Owned by `design`. Published to Cloudflare (Workers static assets) as a preview for rehearsal and pitch practice. It is a guide; the event app is still built from scratch. |

## 3. Timeline on the day (2026-12-06; the event is today, see docs/ROUND2.md for the current clock)
Start time is not fixed. Plans use relative times (T+0 .. T+120). Hard constraint: submission by 3:45 PM (closes 4:00 PM), lunch 12:30-1:15. After freeze, at least 90 min is needed for deploy check, video, deck, README links and submission. Latest safe coding start is therefore about 11:30 AM.

## 4. Branches
- Harness phase (now): `claude-md`, `design`, `harness`, each merged into `main`. The result is tagged `harness-v1`.
- Coding phase (event): `engine`, `ui`, `respond`, created from `main` after the T+0 scaffold commit on top of `harness-v1` (runbook step 5). `main` is the integration branch.
- Dev ports: engine 3000, ui 3001, respond 3002.

## 5. Folder layout (created at T+0)
```
src/
  types.ts                  contract, pasted from docs/CONTRACT.md, then locked
  app/
    layout.tsx  page.tsx  globals.css
    api/analyze/route.ts
  engine/                   Stage 1 rules + correlation (pure functions)
  data/                     seeded generator + committed scenario JSON
  ai/                       Stage 2 client, prompt, cached fallback JSON
  respond/                  remediation, report, economics, attacker stream
  components/               dashboard UI
  state/                    client store (status, audit, stream)
  mocks/                    mock AnalyzeResponse for UI before the engine lands
tests/
  engine/  respond/
```

## 6. File ownership
Enforced by `.claude/ownership.json` (written by the harness session; it must match this table exactly).

| Owner branch | Files |
|---|---|
| main | `docs/DECISIONS.md`, `docs/CONTRACT.md`, `src/types.ts`, `package.json`, the lockfile, `tsconfig.json`, `next.config.*`, `vite.config.*`, `cloudflare.config.*`, `next-env.d.ts`, `eslint.config.*`, `vitest.config.*`, `postcss.config.*` |
| claude-md | `CLAUDE.md`, `README.md`, `docs/SPEC.md`, `docs/DETECTION.md`, `docs/PLAN.md`, `docs/DEMO.md` |
| design | `docs/DESIGN.md`, `docs/design/**` |
| harness | `.claude/**`, `scripts/**`, `.gitignore`, the env example file, `docs/DEPLOY.md` |
| engine | `src/engine/**`, `src/data/**`, `src/app/api/analyze/**`, `tests/engine/**` |
| ui | `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/**`, `src/state/**`, `src/mocks/**`, `public/**` |
| respond | `src/ai/**`, `src/respond/**`, `tests/respond/**` |

Rules:
- `main` is not guarded (integration fixes), but the guard prints a warning there.
- New dependencies are installed only on `main`; other branches then merge `main`.
- `src/types.ts` changes need the user to unlock it; propose changes to the coordinating session first.
- `/api/analyze` route is owned by `engine`; it calls `respond`'s Stage 2 only through the `AssessFn` signature in the contract.

## 7. Commands (npm scripts, fixed names)
| Script | Command |
|---|---|
| dev | `vite dev --port ${PORT:-3000} --strictPort` |
| build | `vite build` |
| start | `vite preview` (optional) |
| deploy:preview | `vinext-cloudflare deploy --preview` (run only when the user asks) |
| typecheck | `tsc --noEmit` |
| lint | `eslint .` |
| test | `vitest run` |

Production deploy is the user typing `npx vinext-cloudflare deploy`. There is no npm script for it, on purpose.

## 8. T+0 runbook (owner: main, about 10 min)
Proven in the harness dry-run on 2026-12-06 (vinext 1.4.7).

1. Scaffold into a scratch directory, not the repo: `npx -y create-vinext-app@latest <scratch>/sitn --platform=cloudflare --use-npm --disable-git --yes`.
2. Copy it into the repo without overwriting harness files: `rsync -a --ignore-existing --exclude .git <scratch>/sitn/ ./`. (Our `.gitignore` is kept and already covers the build folders.)
3. On `main`:
   - `mv app src/app` (vinext always writes a top-level `app/`), then delete `src/app/api/hello`.
   - In `tsconfig.json` set the path alias `"@/*": ["./src/*"]`.
   - `npm i -D vitest eslint typescript-eslint` and `npm i @anthropic-ai/sdk`.
   - In `cloudflare.config.ts`, add `ANTHROPIC_API_KEY: bindings.secret(),` inside the worker's bindings block, next to `ASSETS`.
   - Set the npm scripts from section 7 and remove the template's `deploy` script.
   - Create the two config files below.
4. Paste `docs/CONTRACT.md`'s code block into `src/types.ts`.
   Then create a typed stub for every row of "Module exports" in `docs/CONTRACT.md`.
5. `/verify` passes, commit, push, then create the `engine`, `ui` and `respond` worktrees with `scripts/setup-worktree.sh`.

`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
```

`eslint.config.mjs`:
```js
import tseslint from "typescript-eslint";
export default tseslint.config(
  { ignores: ["node_modules/**", "dist/**", ".vinext/**", ".cloudflare/**", ".next/**", "docs/**"] },
  ...tseslint.configs.recommended,
);
```

If `dev` ever fails to start the Workers runtime (npm 11 skips its postinstall): `npm install-scripts approve workerd` on `main`.

## 9. Machine guards (user-level, do not change)
- A PreToolUse guard blocks Read/Grep/Glob paths and Bash command strings that name env/secret files, `.git/` paths, or the bare word `env`. Write and Edit are not matched. Never name the local env file in a command; refer to it generically in docs.
- A memory guard can deny `npm run dev`, `npm test`, `npm run build`, `vitest`, `tsc` under memory pressure. If denied: report and wait, do not retry in a loop. One shared dev server is preferred; stagger `/verify` runs.

## 10. D18: 60-minute build (user decision 2026-12-06 10:15; overrides the timings in docs/PLAN.md)
Event coding started at 10:15. The lanes keep the PLAN.md task order on this clock:
| Clock | What |
|---|---|
| 10:20-10:40 | Block 1 + 2 core: engine = datasets, detect, `/api/analyze`; ui = 4 zones on mocks, Simulate, funnel, feed, storyboard; respond = assess (cache), economics, plan |
| 10:40 | Sync 1: merge into main; ui switches to the API |
| 10:40-10:55 | Containment drawer, Contain, 403 stream, report, Run Stress Test all-clear |
| 10:55 | Sync 2 + first deploy (user) |
| 10:55-11:15 | Fix blockers only; rehearse |
Cut until after 11:15, in this order: upload, live AI call, animations, WAF rule. Never cut: Simulate, funnel, storyboard, Contain with 403 stream, Run Stress Test, economics badge.
Commit and push small, working pieces at least every 10 minutes.
