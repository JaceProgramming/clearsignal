# Signal in the Noise

Attack-chain detection for small teams without a SOC. A rule engine drops about 99% of log noise in milliseconds, and only the correlated attack chain goes to Claude for a plain-English explanation, MITRE ATT&CK tags and a risk score. One click contains the attacker.

| | Link |
|---|---|
| Live prototype | _TODO: Vercel URL_ |
| Demo video | _TODO: YouTube (unlisted)_ |
| Pitch deck | _TODO: PDF link_ |
| Repository | _TODO: this repo's URL_ |

_TODO: screenshot or GIF of the dashboard in ACTIVE BREACH and CONTAINED._

## Features
- **Three bundled scenarios** (1,000+ synthetic events each): credential stuffing to data exfiltration, API key abuse to privilege escalation, and 100% normal traffic. Plus drag-and-drop JSON/CSV upload.
- **Two-stage detection**: Stage 1 is stateful sliding-window rules and correlation in TypeScript. Stage 2 is Claude Haiku 5.5 with a cached fallback.
- **Four-zone dashboard**: noise funnel, raw/signal log feed, attack storyboard, containment drawer.
- **Response**: copyable Nginx/WAF block rules, revoke commands, Markdown incident report, Contain Threat with an audit log.
- **Noise-Shield economics**: estimated tokens, cost and time with vs. without the filter.
- **Zero false positives**: the normal-traffic stress test raises no alerts.
- **Live containment**: after Contain, the attacker's requests turn into `403 BLOCKED` in the live feed.

## Quick start
Requirements: Node.js 20+ and npm.

```bash
git clone <repo-url>
cd signal-in-the-noise
npm install
npm run dev            # http://localhost:3000
```

Optional live AI: `export ANTHROPIC_API_KEY=...` in your shell before `npm run dev`. Without a key, the app uses the cached AI assessment and labels it `cached`. Everything else works the same.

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
Import the repo in the Vercel dashboard and set `ANTHROPIC_API_KEY` as a project environment variable (optional). See `docs/DEPLOY.md`.

## Credits
- Built with **Claude Code** (Anthropic), using Claude Opus 5.5 for development; the app's Stage 2 uses Claude Haiku 5.5 via the Anthropic API.
- Starter: `create-next-app` (Next.js).
- Libraries: Next.js, React, Tailwind CSS, TypeScript, Vitest, `@anthropic-ai/sdk`. _TODO: add any others from `package.json` at freeze._
- MITRE ATT&CK® is a registered trademark of The MITRE Corporation; technique IDs are used for reference.
- _Kiro: credit here only if it was used (D12)._

## License
_TODO_
