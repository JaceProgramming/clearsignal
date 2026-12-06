# Deploy (Cloudflare Workers via vinext)

Owner: harness. Hosting is Cloudflare (D14). The app is Next.js App Router running on Workers through vinext. The deploy tool is `vinext-cloudflare` (from `@vinext/cloudflare`), which builds with Vite and uploads with the `cf` CLI using `cloudflare.config.ts`. That is not a wrangler config file. Verified in the Step 2 dry-run with vinext 1.4.7 and @vinext/cloudflare 1.5.

## Who does what
| Action | Who | How |
|---|---|---|
| Log in to Cloudflare | user | `! npx cf auth login` (in the Claude prompt) or in a terminal |
| Put the Gemini key in the local env file (local dev only) | user | by hand; never on Cloudflare (D15) |
| Validate deploy setup | Claude, any time | `npx vinext-cloudflare deploy --dry-run` (no build, no upload) |
| Preview deploy | Claude only when the user asks (prompts first) | `npm run deploy:preview` |
| Production deploy | user | `npx vinext-cloudflare deploy` |
Hooks block Claude from login, secrets and production deploys (`.claude/hooks/bash-guard.sh`).

## Round 3: owner mode (user decision 2026-12-06, replaces the "no AI secret on Cloudflare" notes below)
Live AI and the admin alert email run on the deployed Worker only for requests that carry the owner password (`docs/ROUND3.md`). Every other visitor gets the cached answer and no email.
- The user sets five values, by hand, in two places: the Cloudflare dashboard (the Worker `signal-in-the-noise` > Settings > Variables and Secrets > Add, type Secret) and the local secrets file for `npm run dev`.
  - `OWNER_PASSWORD`: long, 16 characters or more (the Worker cannot count wrong guesses).
  - `GEMINI_API_KEY`: from Google AI Studio; set a spend cap on the key.
  - `RESEND_API_KEY`: from the Resend dashboard.
  - `ALERT_EMAIL_TO`: the admin inbox.
  - `ALERT_EMAIL_FROM` (optional): only with a domain verified in Resend. Without it the test sender `onboarding@resend.dev` is used, which delivers only to the address the Resend account was registered with.
- `cloudflare.config.ts` declares the first four for production while `LIVE_ON_CLOUDFLARE` is true. If they are not set on the Worker and the deploy is rejected, set the constant to false and deploy the public demo.
- Smoke test additions: without the password the label says `cached` and the email status says it was skipped; with the password the label says `live` and one email arrives.

## Before the event (once, about 5 min)
1. Cloudflare account (free plan is enough). Run `npx cf auth login` and check with `npx cf auth whoami`.
2. Optional, for live AI in local dev only: a Gemini API key from Google AI Studio. It goes only in the gitignored local env file, never in the repo and never on Cloudflare.

## First deploy (at the T+60 sync, not at the end)
1. On `main`, `/verify` passes and `npx vinext-cloudflare deploy --dry-run` prints "Dry run complete".
2. The user runs `npx vinext-cloudflare deploy`. It builds and uploads the Worker named in `cloudflare.config.ts`. The first deploy creates the Worker.
3. The URL is printed at the end: `https://<worker-name>.<account-subdomain>.workers.dev`. Put it in the README and the submission form.
4. No AI secret on Cloudflare (decision 2026-12-06): the deployed app always serves the cached Stage 2 answer, so visitors never spend the key owner's money. `cloudflare.config.ts` declares `GEMINI_API_KEY` only when the mode is `development` (`npm run dev`); production builds have only `ASSETS` and `IMAGES`. Do not add a `GEMINI_API_KEY` secret in the dashboard.
5. Later deploys: `npx vinext-cloudflare deploy` again.

## Preview vs production
- `npm run deploy:preview` = `vinext-cloudflare deploy --preview`: deploys to the `preview` environment. Use it for checks before a risky change. Claude runs it only when the user asks.
- Production is the plain `vinext-cloudflare deploy`. `--no-promote` uploads a version without sending traffic to it.
- The design prototype in `docs/design/` has its own wrangler config (static assets) and is published separately by the design session; it is not part of the app deploy.

## Smoke test on the workers.dev URL (2 min)
- [ ] Page loads, no console errors.
- [ ] Scenario A → Simulate Attack: funnel numbers, 1 chain, storyboard, drawer.
- [ ] The AI label shows `cached` (the deployed app has no key), and the assessment arrives at once.
- [ ] Contain Threat → CONTAINED; attacker rows show `403 BLOCKED`.
- [ ] Normal Traffic → Run Stress Test → all-clear, 0 chains.

## Local runs
- Default: no key. The cached Stage 2 result is the demo path (D4, D15).
- Live test locally (Gemini 3.1 Flash-Lite): the user writes the line `GEMINI_API_KEY=<key from Google AI Studio>` in the local secrets file that Workers dev reads, in the project root (gitignored), then runs `npm run dev`. Exporting it in the shell before `npm run dev` also works. The storyboard label switches to `live · gemini-3.1-flash-lite`. Verified 2026-12-06 with a fake key: Stage 2 reached Google in about 0.4 s, was rejected and fell back to the cache.
- The machine guard blocks Claude from reading that file. Claude never creates, reads or names it in commands; the user makes it by hand. The env example file in the repo root lists the variable names.
- Without the key in dev mode, the dev server may print a warning about a missing `GEMINI_API_KEY` secret. That is expected; the app uses the cache.

## If something fails
- Build error: run `/verify` on `main`. The Workers build is the same `vite build`.
- `/api/analyze` 500: dashboard → the Worker → Logs (real-time). A missing key must fall back to the cache, never error.
- `Not logged in`: the user runs `npx cf auth login`.
- Venue Wi-Fi: the demo path is the cached result (D4). The live URL still needs to load once.
