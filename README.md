# Signal in the Noise

Attack-chain detection for small teams without a SOC. A rule engine drops about 99% of log noise in milliseconds, and only the correlated attack chain goes to an LLM (Gemini 3.1 Flash-Lite) for a plain-English explanation, MITRE ATT&CK tags and a risk score. One click contains the attacker.

| | Link |
|---|---|
| Live app | https://signal-in-the-noise.simjae325.workers.dev |
| Demo video | _TODO: YouTube (unlisted)_ |
| Pitch deck | _TODO: PDF link_ |
| Repository | https://github.com/JaceProgramming/signal-in-the-noise |

![Dashboard in ACTIVE BREACH: funnel, MITRE strip, storyboard with evidence vs threshold, containment drawer](docs/screenshot-breach.jpg)

Try it yourself: open the live app and press **Play demo**, or go to `/?demo=1`.

## Features
- **Three bundled scenarios** (1,000+ synthetic events each): credential stuffing to data exfiltration, API key abuse to privilege escalation, and 100% normal traffic. Plus drag-and-drop JSON/CSV upload.
- **Two-stage detection**: Stage 1 is stateful sliding-window rules and correlation in TypeScript. Stage 2 is Gemini 3.1 Flash-Lite with a cached fallback (live only in local dev).
- **Four-zone dashboard**: noise funnel, raw/signal log feed, attack storyboard, containment drawer.
- **Response**: copyable Nginx/WAF block rules, revoke commands, Markdown incident report, Contain Threat with an audit log.
- **Noise-Shield economics**: estimated tokens, cost and time with vs. without the filter.
- **Zero false positives**: the normal-traffic stress test raises no alerts.
- **Live containment**: after Contain, the attacker's requests turn into `403 BLOCKED` in the live feed.
- **Why flagged**: every attack step shows its evidence against the rule threshold (e.g. 12 failed logins vs. a threshold of 10), so the verdict is explainable without trusting the AI.
- **MITRE ATT&CK kill chain**: the attack is mapped onto the 14 Enterprise tactics at a glance.
- **Attacker pivot**: after containment the attacker switches IP; the engine re-detects it, the storyboard gains a step, and one more click blocks both IPs.
- **Real web-server logs**: upload an Nginx/Apache access log (combined or common format) as well as JSON/CSV. A sample `access.log` can be downloaded from the app. Rules correlate on user or API key, so IP-only logs mostly end in all-clear.
- **Exec summary**: one click copies a 5-line plain-text summary for Slack or a chat app.
- **Play demo**: one button (or `/?demo=1`) plays the whole story with captions, for anyone opening the link alone.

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
| `npm test` | Vitest unit tests (engine rules, decoys, evidence, log parsing, economics, remediation, pivot, summary) |

## How it works
```mermaid
flowchart LR
  L[Raw logs<br/>JSON / CSV / access.log] --> S1[Stage 1: rule engine<br/>R1-R5 sliding windows<br/>pure TypeScript]
  S1 -->|~99% dropped| N[(Noise)]
  S1 --> C[Correlation<br/>shared IP / user / key<br/>within 30 min]
  C -->|0 chains| OK[All clear<br/>AI not called, $0]
  C -->|chain steps only| S2[Stage 2: Gemini 3.1 Flash-Lite<br/>4 s timeout, cached fallback]
  S2 --> UI[Storyboard + MITRE + risk]
  UI --> R[Contain: Nginx / WAF rule,<br/>revoke, report, audit]
  R --> B[403 BLOCKED stream]
```
The LLM never sees the raw log set: only the chain steps and their flagged events. Rules, thresholds and expected results: [`docs/DETECTION.md`](docs/DETECTION.md). Data contract: [`docs/CONTRACT.md`](docs/CONTRACT.md).

### Numbers the tests prove
Every figure on screen is computed at run time; these are the values the unit tests assert (`tests/engine`, `tests/respond`).

| Scenario | Raw events | Flagged | Dropped | Chains | Steps |
|---|---|---|---|---|---|
| Credential stuffing -> exfil | 1,240 | 16 | 98.7% | 1 | R1 -> R2 -> R3 |
| API key abuse -> privesc | 1,180 | 14 | 98.8% | 1 | R4 -> R5 -> R3 |
| Normal traffic (9 decoys just under each threshold) | 1,050 | 0 | 100.0% | 0 | AI not called |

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
