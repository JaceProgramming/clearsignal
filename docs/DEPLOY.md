# Deploy (Cloudflare Workers via vinext)

Owner: harness. Hosting is Cloudflare (D14). The app is Next.js App Router running on Workers through vinext. The deploy tool is `vinext-cloudflare` (from `@vinext/cloudflare`), which builds with Vite and uploads with the `cf` CLI using `cloudflare.config.ts`. That is not a wrangler config file. Verified in the Step 2 dry-run with vinext 1.4.7 and @vinext/cloudflare 1.5.

## Who does what
| Action | Who | How |
|---|---|---|
| Log in to Cloudflare | user | `! npx cf auth login` (in the Claude prompt) or in a terminal |
| Set the API key as a Workers secret | user | Cloudflare dashboard (below), or a secrets command the user types |
| Validate deploy setup | Claude, any time | `npx vinext-cloudflare deploy --dry-run` (no build, no upload) |
| Preview deploy | Claude only when the user asks (prompts first) | `npm run deploy:preview` |
| Production deploy | user | `npx vinext-cloudflare deploy` |
Hooks block Claude from login, secrets and production deploys (`.claude/hooks/bash-guard.sh`).

## Before the event (once, about 5 min)
1. Cloudflare account (free plan is enough). Run `npx cf auth login` and check with `npx cf auth whoami`.
2. Have the Anthropic API key ready to paste. It does not go in any file in the repo.

## First deploy (at the T+60 sync, not at the end)
1. On `main`, `/verify` passes and `npx vinext-cloudflare deploy --dry-run` prints "Dry run complete".
2. The user runs `npx vinext-cloudflare deploy`. It builds and uploads the Worker named in `cloudflare.config.ts`. The first deploy creates the Worker.
3. The URL is printed at the end: `https://<worker-name>.<account-subdomain>.workers.dev`. Put it in the README and the submission form.
4. Optional, only for a live AI demo (D4): set the secret. Cloudflare dashboard → Workers & Pages → the Worker → Settings → Variables and Secrets → Add → type Secret, name `ANTHROPIC_API_KEY`. Saving a secret creates a new deployment, so no redeploy is needed.
   - The code reads it as `process.env.ANTHROPIC_API_KEY`. `cloudflare.config.ts` declares it with `ANTHROPIC_API_KEY: bindings.secret()` under `env` (runbook step 3), and `nodejs_compat` exposes bindings on `process.env`.
5. Later deploys: `npx vinext-cloudflare deploy` again. Secrets persist across deploys.

## Preview vs production
- `npm run deploy:preview` = `vinext-cloudflare deploy --preview`: deploys to the `preview` environment. Use it for checks before a risky change. Claude runs it only when the user asks.
- Production is the plain `vinext-cloudflare deploy`. `--no-promote` uploads a version without sending traffic to it.
- The design prototype in `docs/design/` has its own wrangler config (static assets) and is published separately by the design session; it is not part of the app deploy.

## Smoke test on the workers.dev URL (2 min)
- [ ] Page loads, no console errors.
- [ ] Scenario A → Simulate Attack: funnel numbers, 1 chain, storyboard, drawer.
- [ ] The AI label shows `cached` (no secret) or `live` (secret set), and the assessment arrives within 4 s.
- [ ] Contain Threat → CONTAINED; attacker rows show `403 BLOCKED`.
- [ ] Normal Traffic → Run Stress Test → all-clear, 0 chains.
- [ ] Key absent: on a preview deploy without the secret (check whether the preview environment has one; the dry-run could not log in to confirm), the label shows `cached` and everything above still works. Never delete the production secret to test this.

## Local runs
- Default: no key. The cached Stage 2 result is the demo path (D4, D15).
- Live test locally: `export ANTHROPIC_API_KEY=...` in the shell, then `npm run dev`. This works because the key is declared with `bindings.secret()`. The dry-run proved it: the SDK ran inside workerd, a fake key got a 401 in 0.5 s, and an unreachable host hit the 4 s timeout. Both fell back to the cache.
- User-only alternative: a local secrets file that Workers dev reads, in the project root. The machine guard blocks Claude from reading it. Claude never creates, reads or names it in commands; the user makes it by hand if they want it. It is gitignored. The env example file in the repo root lists the variable names.

## If something fails
- Build error: run `/verify` on `main`. The Workers build is the same `vite build`.
- `/api/analyze` 500: dashboard → the Worker → Logs (real-time). A missing key must fall back to the cache, never error.
- `Not logged in`: the user runs `npx cf auth login`.
- Venue Wi-Fi: the demo path is the cached result (D4). The live URL still needs to load once.
