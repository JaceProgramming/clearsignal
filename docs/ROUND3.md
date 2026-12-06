# Round 3: one button, one answer (2026-12-06, event day)

Coordinator: session `signal-in-the-noise-2c` on `main`. Message it for merges, contract questions and blockers.
Why: judge feedback. The screen is too technical and too busy for a non-technical owner, the tool only tells two attack stories, and the response is manual. Round 3 keeps everything built so far and changes what the first screen shows.
User decisions (12:45): contract unlocked for the additions below; live AI and email are allowed on the deployed Worker **only behind an owner password**; the admin address is a secret; no video work now.

Where this file disagrees with ROUND2, DESIGN, `.claude/rules/ui.md` (D2 Raw/Signal control, D8 Simulate label) or CLAUDE.md rule 9, this file wins for the main view. All other hard rules hold: D1 (every number computed), Stage 1 pure, synthetic data, no new routes or pages, the LLM sees only chain steps and flagged events, Stage 2 always resolves in 4 s, the `live` / `cached` label is always visible.

## Clock (wall time, submission by 15:45)
| Time | What |
|---|---|
| now | Every lane: `git merge origin/main`, read this file, fix the typecheck errors in your own files (new `RuleId` / `ScenarioId` members), push **signature stubs** |
| 13:10 | Sync A: coordinator merges engine + respond stubs; ui merges main |
| 13:50 | Sync B: engine + respond done, tests green, pushed; coordinator merges; ui merges main |
| 14:20 | ui pushed. Sync C, `/verify` on main, deploy |
| 14:30 | **Feature freeze.** README, deck, submission |

One `/verify` before each push; stagger them (memory guard). If the guard denies a command, report and wait. Report "pushed <sha>" to the coordinator after each push.

## Contract additions (already on main, `src/types.ts` is locked again)
- `ScenarioId` gains `'mixed'`; `RuleId` gains `'R6_PATH_SCAN' | 'R7_INJECTION' | 'R8_BRUTE_FORCE'`.
- `AutoDecision = 'auto-block' | 'needs-approval' | 'watch'`; `AlertStatus { status: 'sent' | 'skipped' | 'failed'; to?; reason? }`.
- `AnalyzeResponse` gains optional `unlocked?: boolean` and `alert?: AlertStatus`.
- Request extras travel as headers, not in `AnalyzeRequest`: `x-owner-pass: <password>` and `x-auto-protect: off`.

## The product flow
1. One button, **Check my logs**, runs the bundled `mixed` log. Dropping a file runs the upload. A small link runs `normal` ("Try a quiet day").
2. Stage 1: 8 rules. Stage 2: one assessment per chain. Policy (`decide`): risk >= 90 `auto-block`, 70..89 `needs-approval`, below 70 `watch`. A hit that is in no chain is also shown as "watching" and never reaches the AI.
3. Auto-protect on (default): an `auto-block` chain is blocked without a click and the server emails the admin. `needs-approval` chains show one **Block it** button. Every block has **Undo**.
4. The block is simulated (client state + 403 stream, as before) and the screen says so. The email is real.

## Owner password (gate for live AI and email)
- Server secrets (never in the repo, never sent to the client, never logged): `OWNER_PASSWORD`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `ALERT_EMAIL_TO`, optional `ALERT_EMAIL_FROM`. Read with `process.env` on the server only.
- `unlocked` = `OWNER_PASSWORD` is set AND the `x-owner-pass` header equals it (constant-time compare). Otherwise the request is served exactly like today's public demo: cached Stage 2, no email, `alert: { status: 'skipped', reason }`. A wrong password is not an error status; the response just says `unlocked: false`.
- Password check without a run: `POST /api/analyze` with `events: []` returns `unlocked` and no chains.

## engine (`src/engine/**`, `src/data/**`, `src/app/api/analyze/**`, `tests/engine/**`)
Stubs by 13:10: entries for the new ids in `STEP_TITLES`, `RULE_CONDITION`, `explainStep`, generator records; `loadScenario('mixed')` may return scenario A until the dataset lands.
- **R6_PATH_SCAN** (entity ip): one IP gets >= 15 responses with status 404 or 403 on >= 15 distinct paths within 60 s. Title "Site scan".
- **R7_INJECTION** (entity ip): >= 3 requests from one IP within 5 min whose path or query (case-insensitive, URL-decoded once) matches SQL injection (`union select`, `' or 1=1`, `sleep(`), path traversal (`../`, `/etc/passwd`) or script injection (`<script`). Title "Injection attempts".
- **R8_BRUTE_FORCE** (entity user): >= 8 failed logins (`POST /login`, 401) on one `user` from one IP within 5 min. Title "Password guessing on one account". Cut at 13:40 if not green (leave the id, never fire).
- Thresholds live in `THRESHOLDS` / `WINDOWS`. Correlation is unchanged (shared entity + 30 min).
- **Existing numbers must not move**: A, B and Normal keep every count in DETECTION §4 and every decoy stays silent (crawler 404s, forgotten password). All current tests stay green.
- `explainStep` rows + `RULE_CONDITION` for R6-R8. New `export function watchHits(hits: RuleHit[], chains: AttackChain[]): RuleHit[]` in `src/engine/explain.ts` (hits whose events are not a step of any chain).
- **Dataset `mixed`** (prefix `M-`, seeded, committed JSON, about 3,500 events, all nine decoys in the background), four separate stories that share no entity:
  1. A's chain R1 -> R2 -> R3 (`203.0.113.7`, `m.chen`).
  2. B's chain R4 -> R5 -> R3 (`key_ci_7f3a`, `198.51.100.23-25`).
  3. New chain R6 -> R7: one scanner IP in `203.0.113.0/24` probes about 40 distinct paths in under 60 s, then sends about 6 injection requests. Probe paths must not contain the strings `env` or `.git` (machine guard): use `/wp-admin`, `/phpmyadmin`, `/backup.sql`, `/config.php.bak`, `/server-status` and similar.
  4. A lone R8: 9 failed logins on one user from one `198.51.100.x` IP, no success. No chain.
  Expected: chains 3, plus 1 watch hit. Assert every count in `tests/engine/`, then send the numbers to the coordinator for DETECTION §4.
- Test: `mixed` -> `toAccessLog` -> `parseUpload` -> `detect` still finds the R6 -> R7 chain (the rules that need only IP and URL work on a plain access log; the query string must survive parsing).
- **Route**: `unlocked = isUnlocked(req.headers.get('x-owner-pass'))` (`@/ai/gate`); Stage 2 uses `assess` when unlocked, `assessCached` when not (both `@/ai/assess`); then `alert = await notifyAdmin({ chains, assessments, stats, hits, unlocked, autoProtect: req.headers.get('x-auto-protect') !== 'off' })` (`@/ai/notify`, always resolves); respond with `unlocked` and `alert`. `events: []` stays valid. Route tests for locked, unlocked and wrong password (inject the mail sender, no network).

## respond (`src/ai/**`, `src/respond/**`, `tests/respond/**`)
Stubs by 13:10: every export below with its final signature; new-id entries in `RULE_MITRE`, `attackerStream`, `brief.ts`.
- `src/respond/policy.ts`: `export const POLICY = { AUTO_BLOCK_AT: 90, APPROVE_AT: 70 } as const`; `export function decide(a: Pick<AiAssessment, 'riskScore'>): AutoDecision`.
- `src/respond/plain.ts` (words for a non-technical owner: no rule ids, no MITRE, no "exfil", "privesc", "WAF"):
  - `export const RULE_PLAIN: Record<RuleId, string>` (short plain name per rule).
  - `export function describeChain(chain: AttackChain, assessment?: AiAssessment): { headline: string; story: string[]; nextSteps: string[] }`: headline at most 70 characters (e.g. "Someone broke into an account and downloaded customer data"), one story sentence per step, 2-4 next steps built from `chain.entities` (reset this user's password, revoke this key, treat the exported files as leaked).
  - `export function describeWatch(hit: RuleHit): { headline: string; detail: string }`.
- `src/ai/cache.ts`: cached answers keyed by the chain's rule sequence (`R1>R2>R3` -> the A text, 92; `R4>R5>R3` -> the B text, 88; `R6>R7` -> new text, a score in the 70s), then the existing per-scenario entry, then the formula. A pivoted chain (`R1>R2>R3>R1`) keeps the A answer. `RULE_MITRE`: R6 T1595 Active Scanning (Reconnaissance), R7 T1190 Exploit Public-Facing Application (Initial Access), R8 T1110.001 Password Guessing (Credential Access).
- `src/ai/assess.ts`: `export const assessCached: AssessFn` (never calls the network). `src/ai/live.ts`: add a scoring rubric to the system prompt (confirmed data theft after an account or key takeover: 90+; takeover or admin changes without confirmed theft: 80-89; probing and failed attempts only: below 80) and ask for plain words.
- `src/ai/gate.ts`: `export function isUnlocked(pass: string | null | undefined): boolean` (false when `OWNER_PASSWORD` is unset; constant-time compare).
- `src/respond/alertEmail.ts` (pure): `export function buildAlertEmail(input: { chains: AttackChain[]; assessments: AiAssessment[]; stats: Stage1Stats; hits: RuleHit[] }): { subject: string; html: string; text: string; signature: string } | null`. `null` when no chain decides `auto-block`. Content: what happened (`describeChain`), what we did (blocked which addresses), what to do next, and how many other incidents wait for approval. Every log-derived string is HTML-escaped. Inline styles only, readable without images.
- `src/ai/notify.ts`: `export async function notifyAdmin(input: { chains; assessments; stats; hits; unlocked: boolean; autoProtect: boolean }): Promise<AlertStatus>`. Skipped (with a plain reason) when locked, auto-protect off, nothing to send, or a secret is missing. Otherwise `fetch('https://api.resend.com/emails')` with `Authorization: Bearer`, JSON `{ from, to, subject, html, text }`, `Idempotency-Key` = signature + a 5-minute time bucket, `AbortSignal.timeout(3000)`. Never throws. `to` in the result is masked. `from` defaults to `Signal in the Noise <onboarding@resend.dev>`. `export function setMailSender(fn)` for tests. No new npm dependency.
- Tests for policy tiers, plain text (no jargon words), cache keys, gate, email (escaping, null case), notify (skip reasons, masked address, failure does not throw).

## ui (`src/components/**`, `src/state/**`, `src/app/globals.css`, `src/app/page.tsx`)
Start now on the layout with scenario A, switch the sample to `'mixed'` after Sync A. Two workers on separate files: (1) `src/state/**`, (2) `src/components/**` + CSS. Call engine and respond only through `src/state/source.ts`.

Main view, one centred column (max about 760 px), in this order:
1. **Header**: product name, an Auto-protect switch, an owner lock button. Nothing else.
2. **Run card** (idle): one question ("Is anything attacking us right now?"), one primary button **Check my logs**, a drop zone line ("or drop your own log file"), the link "Try a quiet day".
3. **Progress** (streaming / analyzing): three plain steps with a count each: reading lines, setting aside normal traffic, asking the AI about what is left. Skeleton cards, no layout jump.
4. **Verdict**: one sentence built from state ("1 attack blocked for you. 2 need your OK." / "All clear. Nothing needs you."), then one summary line: lines read, percent ignored as normal, incidents, AI `live` or `cached`, email status.
5. **Incident cards**, one per chain, highest risk first: tier pill (word + icon, never colour alone), risk score, `describeChain().headline`, what we did ("Attacker address blocked (demo block) · Admin emailed · Undo") or the **Block it** button. Expanding a card shows the story lines and the next-step checklist.
6. **Watching**: one line per `watchHits` entry, from `describeWatch`.
7. **Show technical details** (closed by default): the existing LogFeed, MITRE strip, Storyboard with evidence, remediation code blocks, report / summary buttons, economics, stage timings, audit log. Reuse the components; do not rebuild them.

State:
- Per-chain block state (`auto` | `manual` | none) replaces the single Contain. Keep `IncidentStatus`: `active-breach` while a non-watch chain is unblocked, `contained` when all are blocked, `all-clear` with 0 chains. One 403 stream per blocked chain; Undo stops it.
- On result, for each chain where `decide(assessment) === 'auto-block'` and Auto-protect is on: block it (audit actor `system`). Show `response.alert` as the email status with its reason when not sent.
- Owner lock: a password field (type `password`, with a visible label), kept in memory and `sessionStorage` only. Verify with an empty-events request; show "Owner mode on: live AI and email alerts" or "Wrong password". Send `x-owner-pass` on every analyze call and `x-auto-protect: off` when the switch is off.
- `?demo=1` just presses the button. Remove the scenario tabs, Simulate / Replay / Reset, the caption bar and the 1 / 2 / 3 / c / r shortcuts. The pivot button may stay inside details if it still works, otherwise remove it.

Acceptance (the user asked for these by name):
- **No text leaves its card or pill at any width.** Check 375, 768 and 1280 px in the browser with the longest real strings (long IPs lists, long file names, the longest headline). Pills wrap (`white-space: normal`), flex children have `min-width: 0`, long tokens use `overflow-wrap: anywhere`. No `nowrap` on anything that holds data.
- 16 px minimum body text, one primary button per state, red used once per screen, 44 px touch targets, visible focus, `prefers-reduced-motion` respected.
- No technical word in the main view (no rule id, MITRE id, "Stage 1", "WAF", "exfil", "privesc", "tok").

## coordinator
Contract, this file, CLAUDE.md and DETECTION updates, `cloudflare.config.ts` secrets, merges at the sync points, `/verify`, deploy, a local test send of the email, README.

## Cut order
1. R8 and the lone watch hit (13:40). 2. Pivot inside details. 3. Email on the deployed site (stays local only).
Never cut: the single button, the verdict, the mixed log, auto-block at 90, the overflow check.

## Round 3.1: light dashboard (user feedback 13:02, wins over the "ui" main-view list above)
The user looked at the first build: too many buttons and words, the result is not understood at a glance, and it looks hard. They want a white theme with black text, charts, and wording for native English readers. Reference style: clean light security dashboards (stat tiles, a risk gauge, small bar charts, a short findings table).

Theme (tokens in `@theme`, whole app including details): page `#f6f7f9`, cards `#ffffff`, text `#111827`, muted `#4b5563`, border `#e5e7eb`, primary `#2563eb`; status red `#dc2626` (serious), amber `#b45309` (needs OK), green `#15803d` (blocked / safe), grey `#6b7280` (watching). Contrast 4.5:1 minimum. No dark surfaces.

Before the click (max 2 visible controls):
- Header: product name on the left, one **Settings** button on the right. Its popover holds the Auto-protect switch and the owner sign-in. Nothing else in the header.
- Centre: headline "Are we under attack?", one primary button **Check my logs**, one quiet text link **More options** that reveals "Use my own log file" and "Try a quiet day".

Result (max width about 1040 px, cards in a grid, stacks on phone):
1. **Status card** (wide): a large icon and at most four words ("1 attack blocked"), one short line under it ("2 more need your OK"). A small `AI: live` / `AI: cached` chip. One email line only when it matters ("Alert emailed to j***@…" or "Sign in to get email alerts").
2. **Risk gauge** (beside the status card): a half-circle SVG gauge for the highest risk score, the number in the middle, one word under it (High / Medium / Low from the policy thresholds).
3. **Three stat tiles**, each one number, one label of at most three words and one small chart:
   - "Lines checked": the raw count, with a single stacked bar, normal vs suspicious (from `stats`).
   - "Incidents": the chain count, with a segmented bar or donut by state: blocked, needs OK, watching.
   - "When it happened": a small bar chart of flagged events per time bucket across the log's own time range (from `hits` + `events[].ts`), so the attack bursts are visible.
4. **Incidents table**, one row each, highest risk first: a status icon and word, a short title (at most about 32 characters, from `describeChain().title`), a thin 0-100 risk bar with the number, and one action on the right: a **Block** button, or "Blocked" with a small Undo link. Clicking the row opens the story and next steps. The IP list and "(demo block)" move inside the opened row. The watch item is a last, greyed row with the word "Watching".
5. Below: one text link **Technical details**, and "Check again" as a small secondary button in the header. Footer, one short line: "Demo data. Blocks are simulated."

Rules: charts are inline SVG (no new dependency), every figure is computed (D1), each chart has a text label so nothing depends on colour alone, and the overflow check (375 / 768 / 1280) still applies. Wording: short, everyday English, sentence case, no sentence over about 12 words in the main view.

respond: `describeChain` also returns `title` (at most 32 characters, e.g. "Account break-in and data theft", "Leaked key misused", "Website scan and break-in attempt"); `describeWatch` also returns a `title` (e.g. "Password guessing on one account").

## Round 3.2: proof of AI, test email, Advanced view (2026-12-06, main)
- **Was it the AI?** The status chip reads `AI: live · gemini-3.1-flash-lite · 1.2 s` (blue, with a dot) or `AI: cached · saved answer` (grey). Each incident row opens to "What the AI says" with the AI's own text and the same source tag. The progress step says "Asking the live AI" only in owner mode. Live calls use temperature 0 so scores repeat.
- **Send test email** (owner mode only, in the status card after a result): header `x-alert: test` on `/api/analyze`. The server emails the alert now about the most serious chain, even when nothing reached 90 and when Auto-protect is off. Subject starts "Test alert:". Each press is a new email (unique idempotency key). Without the owner password it is skipped like every other email.
- **Advanced view** (Settings switch, remembered in the browser, `?advanced=1`): off by default. On: pipeline cards (rules, AI, response), the AI assessments table (rules, lines sent, risk, decision, source, MITRE ids) and the Round 2 technical panels. The simple view no longer has a "Technical details" link.
- Demo order: Settings > sign in > Check my logs > point at the `AI: live` chip > open the first incident ("What the AI says") > Send test email > show the inbox > Settings > Advanced view.
