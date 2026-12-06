# ClearSignal

_Find the signal in the noise._

**One button answers "Are we under attack?"** for a small team with no security staff.

ClearSignal reads thousands of server log lines, sets the normal ones aside with plain rules, and sends only the few linked "attack stories" to an AI for a plain-English explanation and a risk score. The most dangerous attack is blocked automatically and the owner gets an email.

| | Link |
|---|---|
| Live app | https://clearsignal.simjae325.workers.dev |
| Advanced view | https://clearsignal.simjae325.workers.dev/?advanced=1 |
| Demo video | _TODO: YouTube (unlisted)_ |
| Pitch deck | _TODO: PDF link_ |
| Repository | https://github.com/JaceProgramming/clearsignal |

The earlier address, https://signal-in-the-noise.simjae325.workers.dev, from when the project was called Signal in the Noise, still works.

![Result screen: 1 attack blocked, risk gauge at 92, 3,500 lines checked, four incidents](docs/images/result.jpg)

Try it: open the live app and press **Check my logs**. No sign-up, no key.

## Contents
- [The problem](#the-problem)
- [The idea](#the-idea)
- [What you see](#what-you-see)
- [Setup](#setup)
- [How it works](#how-it-works)
- [Numbers the tests prove](#numbers-the-tests-prove)
- [Project layout](#project-layout)
- [Deploy](#deploy)
- [What is real and what is simulated](#what-is-real-and-what-is-simulated)
- [Credits](#credits)
- [License](#license)

## The problem
Every server writes one log line per request. An attack leaves traces there, but they are a few lines hidden among thousands of normal ones. Large companies have a security team and costly tools to watch logs. A small business or a solo developer has neither, so nobody reads the log.

Sending every line to an AI is not the answer: it is slow, it costs money on every run, and the AI can be wrong about ordinary traffic.

## The idea
Two stages, cheap first and smart second.

1. **Stage 1: rules.** Eight fixed rules in plain TypeScript check every line. Fast, free, and the same answer every time. About 98% of the lines are set aside as normal.
2. **Stage 2: AI.** Only the suspicious lines that link into one story (an attack chain) go to Gemini 3.1 Flash-Lite. The AI never sees the raw log.

Then the tool acts on the risk score:

| Risk score | What happens |
|---|---|
| 90 or more | Blocked automatically, and the owner gets an email |
| 70 to 89 | The owner sees one **Block** button |
| Below 70 | Watched only |

## What you see

### 1. One button
![Start screen with the question "Are we under attack?" and one button, Check my logs](docs/images/start.jpg)

**Check my logs** runs a bundled 3,500-line sample log. Under **More options** you can upload your own file (JSON, CSV, or an Nginx/Apache access log) or try a quiet day with no attack.

### 2. One answer
The result page (top of this file) has a status card, a risk gauge, three tiles and an incidents table sorted by risk. Each row has one action: **Block**, or **Undo** if it is already blocked.

### 3. The story behind each incident
![An open incident: what the AI says, what happened in three steps, and what to do next](docs/images/incident.jpg)

Open a row to read what the AI says, what happened step by step, and a short checklist of what to do next. A badge always shows whether the AI answer is **live** or **cached**.

### 4. Advanced view for technical readers
![Advanced view: rules stage, AI stage, response, the AI assessments table and the cost comparison](docs/images/advanced.jpg)

Switch it on in **Settings** or add `?advanced=1`. It shows the pipeline, the rule IDs, the lines sent to the AI, MITRE ATT&CK tags, copyable firewall rules, a downloadable incident report, the cost comparison and the audit log.

### The sample log holds four stories

| # | Story | Rules | Result |
|---|---|---|---|
| 1 | Leaked passwords tried on many accounts, one login works, customer files are downloaded | R1 → R2 → R3 | Risk 92: blocked automatically |
| 2 | A leaked API key is used from several places, gives itself admin rights, downloads data | R4 → R5 → R3 | Risk 88: needs the owner's OK |
| 3 | One visitor scans the site for hidden pages, then tries injection | R6 → R7 | Risk 74: needs the owner's OK |
| 4 | Nine failed password guesses on one account | R8 | Watched only, never sent to the AI |

## Setup

Requirements: **Node.js 20 or later** and npm.

```bash
git clone https://github.com/JaceProgramming/clearsignal.git
cd clearsignal
npm install
npm run dev
```

Open http://localhost:3000 and press **Check my logs**.

That is all. With no keys the app works fully: the AI answer comes from a saved copy and is labelled **cached**, and no email is sent.

### Optional: live AI and the alert email (owner mode)
Live AI calls and the alert email run only when the request carries the owner password. Set these values in your shell before `npm run dev`, or in the local secrets file that Workers dev reads (gitignored; never commit it):

| Variable | What it is |
|---|---|
| `OWNER_PASSWORD` | The password you type under Settings > Owner password. Use 16 characters or more. |
| `GEMINI_API_KEY` | A key from [Google AI Studio](https://aistudio.google.com). Turns the badge to **AI: live**. |
| `RESEND_API_KEY` | A key from [Resend](https://resend.com), for the alert email. |
| `ALERT_EMAIL_TO` | The inbox that receives the alert. |
| `ALERT_EMAIL_FROM` | Optional. Only with a domain verified in Resend. |

```bash
export OWNER_PASSWORD='choose-a-long-password'
export GEMINI_API_KEY='your-key'
npm run dev
```

Then open **Settings**, enter the owner password and run the check again. Without `ALERT_EMAIL_FROM`, Resend's test sender delivers only to the address the Resend account was registered with.

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server (port from `PORT`, default 3000) |
| `npm test` | Vitest unit tests (264 tests in 22 files) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run build` | Production build |

## How it works

```mermaid
flowchart LR
  L[Log lines<br/>sample, JSON, CSV<br/>or access log] --> S1[Stage 1: 8 rules<br/>pure TypeScript]
  S1 -->|about 98% set aside| N[(Normal traffic)]
  S1 --> C[Link hits into chains<br/>same IP, user or key<br/>within 30 min]
  C -->|0 chains| OK[All clear<br/>AI not called]
  C -->|single hit| W[Watch only]
  C -->|chain lines only| S2[Stage 2: Gemini 3.1 Flash-Lite<br/>4 s limit, cached fallback]
  S2 --> P{Risk score}
  P -->|90+| A[Auto-block<br/>+ email to owner]
  P -->|70-89| B[Block button]
  P -->|below 70| W
```

### The eight rules

| Rule | Plain meaning | Fires when |
|---|---|---|
| R1 | Leaked passwords tried on many accounts | 10+ failed logins from one IP in 60 s, on 5+ users |
| R2 | Login from the attacker's address | A successful login from an IP that R1 flagged in the last 15 min |
| R3 | Mass download of data | 20+ exports, or 50 MB+, by one account in 5 min |
| R4 | One key used from many places | One API key seen from 3+ IPs in 10 min |
| R5 | A normal account doing admin work | A successful `/admin` request by a non-admin |
| R6 | Scanning the site | 15+ "not found" or "forbidden" answers on 15+ paths in 60 s |
| R7 | Injection attempts | 3+ requests with attack patterns in the URL in 5 min |
| R8 | Guessing one account's password | 8+ failed logins on one user from one IP in 5 min |

Two hits join into one chain when they share an IP, a user or a key and happen within 30 minutes. A chain needs at least two hits; a single hit is only watched. Full detail: [`docs/DETECTION.md`](docs/DETECTION.md).

### The AI
- It receives one chain and that chain's flagged lines only: 16, 14 and 46 lines for the three chains, never the 3,500.
- It returns a plain explanation, MITRE ATT&CK tags and a risk score from 0 to 100.
- It always answers. After 4 seconds the app shows a saved answer, and the badge says **live** or **cached**.
- The live call runs only for the owner, so visitors to the public site never spend the owner's money.

### Design choices
- One page and one endpoint, `POST /api/analyze`. No database; the server stores nothing.
- Every number on screen is computed at run time. None is typed in by hand.
- Secrets stay on the server. The admin address is shown masked.

## Numbers the tests prove
These values are asserted by unit tests in `tests/engine` and `tests/respond`, and they match the live screen.

| Log | Lines | Suspicious | Set aside | Chains | AI |
|---|---|---|---|---|---|
| Sample log (four stories) | 3,500 | 85 | 97.6% | 3, plus 1 watch item | 76 lines sent |
| Quiet day (9 decoys) | 1,050 | 0 | 100.0% | 0 | Not called |

- **No false alarms.** The quiet-day log contains nine decoys that sit just under a threshold: a shared office address, a forgotten password, a travelling user, a real admin, a large but legitimate export. None raises an alert.
- **Cheaper.** For the sample log the app estimates about 42 times fewer tokens and about 29 times lower cost than sending every line to the AI (201.8k tokens against 4.8k). On a quiet day the cost is zero. Method and price source: [`docs/DETECTION.md`](docs/DETECTION.md) §5.
- **Fast.** The rule stage handles the 3,500 lines in a few milliseconds, measured in the browser.

## Project layout

```
src/
  app/          the page and the /api/analyze route
  engine/       Stage 1: the eight rules and chain linking (pure, no I/O)
  ai/           Stage 2: Gemini call, cached fallback, owner gate, alert email
  respond/      risk policy, plain-English text, firewall rules, report, economics
  data/         synthetic log generator and upload parsers
  components/   the screen
  state/        client state: blocks, undo, audit log
  types.ts      the shared data contract
tests/          Vitest: every rule, every expected number, every decoy
docs/           design documents and decisions
```

| Document | What it holds |
|---|---|
| [`docs/REPORT-GUIDE.md`](docs/REPORT-GUIDE.md) | Full briefing of the project in plain words |
| [`docs/DETECTION.md`](docs/DETECTION.md) | Rules, thresholds, expected results, cost method |
| [`docs/ROUND3.md`](docs/ROUND3.md) | The current product plan |
| [`docs/CONTRACT.md`](docs/CONTRACT.md) | The data contract |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Deploy steps |

## Deploy
The app runs on Cloudflare Workers through [vinext](https://github.com/cloudflare/vinext) (the Next.js App Router API on Vite).

```bash
npx cf auth login                        # once
npx vinext-cloudflare deploy --dry-run   # check the setup
npx vinext-cloudflare deploy             # build and upload
```

For owner mode on the deployed Worker, add the variables from [Setup](#optional-live-ai-and-the-alert-email-owner-mode) as Secrets in the Cloudflare dashboard (the Worker > Settings > Variables and Secrets). Details: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## What is real and what is simulated
- **The data is synthetic.** All logs are generated from a fixed seed. IPs use the documentation ranges (RFC 5737). No real users or systems are involved.
- **The block is simulated.** It happens in the browser: the attacker's later requests show as `403 BLOCKED`. No real firewall is changed. The firewall rules in Advanced view are real text you could paste into Nginx or a Cloudflare rule.
- **The email is real.** In owner mode the server sends the alert through Resend.
- **On the public site** without the password, the AI answer is a saved one and no email is sent.
- A plain web-server log has no user or key, so only R6 and R7 work fully on it.

## Credits
- Team **Elephant**.
- Built with **Claude Code** (Anthropic) during the event, as three parallel sessions (rule engine, screen, AI and response) plus one coordinating session. Instructions, design documents and a static prototype were prepared before the event; the application code was written on the day.
- The app's AI stage uses Gemini 3.1 Flash-Lite through the Gemini API. Email is sent through Resend.
- Platform and libraries: Cloudflare Workers, vinext, Vite, React, Tailwind CSS, TypeScript, Vitest, ESLint.
- MITRE ATT&CK® is a registered trademark of The MITRE Corporation; technique IDs are used for reference.

## License
[MIT](LICENSE)
