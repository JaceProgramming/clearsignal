# Spec: acceptance criteria

One checkbox per module, plus the three creativity hooks and the submission. A box is ticked only when it is visible at the deployed URL and `/verify` is green. Decisions referenced as D1-D17 are in `docs/DECISIONS.md`; types are in `docs/CONTRACT.md`; rule numbers are in `docs/DETECTION.md`; visual states are in `docs/DESIGN.md`.

## M1 Data and upload (owner: engine)
- [ ] Three committed scenario files in `src/data/` from a seeded generator (re-running it gives identical files): `cred-stuffing` 1,240 events, `api-key-abuse` 1,180, `normal` 1,050, with the attacks and decoys from DETECTION §4. Upload: `src/data/parse.ts` accepts a JSON array of `LogEvent` or CSV with header `ts,ip,user,method,path,status,bytes,ua` (+ optional `apiKey,role,sessionId`), 2 MB cap, parsed in the browser. A bad file shows a one-line inline error and never crashes the page (D7).

## M2 Detection engine (Stage 1: engine; Stage 2: respond)
- [ ] `POST /api/analyze` takes an `AnalyzeRequest` and returns an `AnalyzeResponse`. It is stateless (D6). Stage 1 `detect` returns the exact counts in DETECTION §4 (unit tests) and a measured `stage1Ms`. Stage 2 (`AssessFn`) runs once per chain and never for 0 chains. It calls `gemini-3.1-flash-lite` when `GEMINI_API_KEY` is set (local dev only), with a 4 s timeout, then falls back to cached JSON (`source: 'cache'`). Cached is the default demo path (D4). The route calls Stage 2 only through `AssessFn`.
  - Gemini notes for `respond`: REST `generateContent` with `responseMimeType: application/json` and `responseJsonSchema`; thinking stays at the model default (minimal); skip parts marked `thought`; accept only `finishReason: STOP`.

## M3 Dashboard (owner: ui)
- [ ] Four zones on one page: funnel on top ("1,240 raw -> 98.7% dropped -> N chains", every number from `stats`, D1); log feed on the left with a `Raw | Signal` segmented control (D2); Attack Storyboard in the center rendering 1..6 step cards, each expandable to its linked raw logs (D9); Containment Drawer on the right with a status badge. The button reads "Simulate Attack" or "Run Stress Test" depending on the scenario (D8) and drip-feeds events over 2-3 s. All `IncidentStatus` states render as in DESIGN.md: idle, streaming, analyzing, active-breach, contained, all-clear. A `live` / `cached` label is always visible next to the AI output.

## M4 Response and audit (generators: respond; rendering and state: ui)
- [ ] The drawer shows a copyable Nginx deny rule and WAF rule with the attacker IPs (`PlanFn`), copyable session or key revoke commands, and a "Download report" button giving a Markdown file (`ReportFn`) with chain, MITRE, timeline, actions and audit. "Contain Threat" flips the badge from red ACTIVE BREACH to green CONTAINED and appends a timestamped `AuditEntry`. Each copy and download also writes an audit row. All of this is client-side state (D6).

## Creativity hooks
- [ ] **H1 Noise-Shield economics badge** (respond computes, ui renders): `EconomicsFn` output shows without-filter vs with-filter tokens, est. USD and est. seconds, plus the ratio, labelled "est.". It uses the price constant and method in DETECTION §5. No hardcoded figures (D5).
- [ ] **H2 Zero false positives**: "Run Stress Test" on Normal Traffic ends in the all-clear state showing 0 threats and 1,050 events cleared (wording per DESIGN.md), 0 chains, AI not called, badge showing $0. Backed by the decoy tests in DETECTION §4.
- [ ] **H3 Live containment**: after Contain, `AttackerStreamFn` emits attacker requests at 1 per 800 ms for 15 s (D10). The feed renders them as `403 BLOCKED` rows while other traffic stays `200`.

## Round 2 hooks (docs/ROUND2.md)
- [x] **H4 Why flagged**: each storyboard card shows observed vs threshold from `explainStep`.
- [x] **H5 Play demo**: top-bar button and `/?demo=1` autoplay the demo path with computed captions.
- [x] **H6 Access-log upload**: Nginx/Apache combined/common format, sample `access.log` download, round trip equals the JSON path.
- [x] **H7 MITRE kill-chain strip**: 14 Enterprise tactics, hit tactics marked.
- [x] **H8 Attacker pivot**: new IP re-detected in the browser, chain grows a step, Contain again blocks both IPs.
- [x] **H9 Exec summary**: 5-line copyable brief; report covers pivots.

## Submission (after freeze, D13/D14)
- [ ] All four links work from a phone in a private window by 3:45 PM:
  1. Live app on Cloudflare (a `workers.dev` URL or a custom domain). The user runs the production deploy; steps are in `docs/DEPLOY.md` (D14)
  2. Unlisted YouTube demo (also the backup video)
  3. 6-slide deck (PDF)
  4. GitHub repo with README setup steps and credits

## Out of scope
Auth, database, multiple pages, real log ingestion, persistence across reloads, mobile layout beyond "not broken".
