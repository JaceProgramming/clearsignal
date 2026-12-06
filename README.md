# Signal in the Noise

Attack-chain detection for small teams without a SOC. A rule engine drops about 99% of log noise in milliseconds, and only the correlated attack chain goes to Claude for a plain-English explanation, MITRE ATT&CK tags and a risk score. One click contains the attacker.

| | Link |
|---|---|
| Live app | https://signal-in-the-noise.simjae325.workers.dev |
| Demo video | _TODO: YouTube (unlisted)_ |
| Pitch deck | _TODO: PDF link_ |
| Repository | https://github.com/JaceProgramming/signal-in-the-noise |

_TODO: screenshot or GIF of the dashboard in ACTIVE BREACH and CONTAINED._

## Features
- **Three bundled scenarios** (1,000+ synthetic events each): credential stuffing to data exfiltration, API key abuse to privilege escalation, and 100% normal traffic. Plus drag-and-drop JSON/CSV upload.
- **Two-stage detection**: Stage 1 is stateful sliding-window rules and correlation in TypeScript. Stage 2 is Gemini 3.1 Flash-Lite with a cached fallback (live only in local dev).
- **Four-zone dashboard**: noise funnel, raw/signal log feed, attack storyboard, containment drawer.
- **Response**: copyable Nginx/WAF block rules, revoke commands, Markdown incident report, Contain Threat with an audit log.
- **Noise-Shield economics**: estimated tokens, cost and time with vs. without the filter.
- **Zero false positives**: the normal-traffic stress test raises no alerts.
- **Live containment**: after Contain, the attacker's requests turn into `403 BLOCKED` in the live feed.

## Quick start
Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/JaceProgramming/signal-in-the-noise.git
cd signal-in-the-noise
npm install
npm run dev            # http://localhost:3000
```

No API key is needed: the cached AI assessment is the default and is labelled `cached`. To try the live Gemini call locally, put `GEMINI_API_KEY=...` (a key from Google AI Studio) in a local env file in the project root, or export it in the shell, then run `npm run dev`. The label switches to `live`. See `docs/DEPLOY.md`.

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | Dev server (port from `PORT`, default 3000) |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests (engine rules, decoys, economics, remediation) |

## How it works
```
logs -> Stage 1 rules (R1-R5, sliding windows) -> correlation -> attack chain -> Stage 2 Claude (or cache) -> storyboard + response
         ~1,240 events                              16 events      1 chain of 3 steps
```
Rules, thresholds and expected results: [`docs/DETECTION.md`](docs/DETECTION.md). Data contract: [`docs/CONTRACT.md`](docs/CONTRACT.md).

## Data
All datasets are synthetic and generated from a fixed seed. IPs use the documentation ranges (RFC 5737). No real users or systems are involved.

## Deploy
Runs on Cloudflare Workers via [vinext](https://github.com/cloudflare/vinext) (Next.js on Workers). Deploy steps: see [`docs/DEPLOY.md`](docs/DEPLOY.md). The deployed app has no AI key and always uses the cached AI assessment. The live call is for local dev only, so visitors never spend the key owner's money.

## Credits
- Built with **Claude Code** (Anthropic), using Claude Opus 5.5, Sonnet 5.5 and Fable 5.2 for planning and development; the app's Stage 2 uses Gemini 3.1 Flash-Lite via the Gemini API (local dev).
- Starter: vinext new-project template (Next.js on Cloudflare Workers).
- Libraries and platform: vinext (the Next.js App Router API on Vite), Vite, Cloudflare Workers and the `cf` CLI, React, Tailwind CSS, TypeScript, Vitest, ESLint.
- Prepared before the event: instructions, guides, Claude Code hooks and a static UI prototype (`docs/`, `.claude/`). The application code was written during the event.
- MITRE ATT&CK® is a registered trademark of The MITRE Corporation; technique IDs are used for reference.

## License
_TODO_
