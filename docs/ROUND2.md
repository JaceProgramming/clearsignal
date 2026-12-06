# Round 2: score boosters (2026-12-06, event day)

Coordinator: session `signal-in-the-noise-2c` on `main` (replaces `signal-in-the-noise-bf`). Message it for merges, contract questions and blockers.
The MVP (M1-M4, H1-H3) is merged and deployed. Round 2 adds H4-H9 below. All existing hard rules hold: `src/types.ts` stays locked (no new contract types: helpers return inferred shapes, the UI uses `ReturnType<typeof fn>`), D1 (every number computed), Stage 1 pure, synthetic data only, no new routes or pages.

## Clock (wall time, submission by 15:45)
| Time | What |
|---|---|
| 12:00 | Every lane: `git merge main`, read this file, start |
| by 12:20 | engine + respond push **signature stubs** (exported functions with final signatures, may return empty) so ui can code against them |
| 12:25 | Sync A (coordinator): merge engine, respond into main; ui merges main |
| by 13:15 | engine + respond: functions done, tests green, pushed |
| 13:20 | Sync B: merge engine, respond; ui merges main |
| by 13:45 | ui: all wiring done, pushed. H8 (pivot) is cut if not green by 13:40 |
| 13:50 | Sync C (last merge), `/verify` on main, deploy |
| 14:00 | **Feature freeze.** README (H9), video, deck, submission |

Lanes: one `/verify` before each push; if the memory guard denies it, report to the coordinator and wait. Report "pushed <sha>" to the coordinator after each push.

## H4 "Why flagged": evidence vs threshold (engine -> ui)
- engine, new `src/engine/explain.ts`:
  - `export const RULE_CONDITION: Record<RuleId, string>`: one plain sentence per rule, from DETECTION §2.
  - `export function explainStep(step: ChainStep, events: LogEvent[]): { label: string; observed: number; threshold: number; unit: string; op: '>=' | '<='; met: boolean }[]`, pure, computed from `step.eventIds` and the existing `THRESHOLDS` / `WINDOWS` in `detect.ts` (import them, never re-type numbers).
    - R1: failed logins (>= 10), distinct users (>= 5), window seconds (<= 60).
    - R2: minutes after the attacker IP's last failure (<= 15).
    - R3: requests (>= 20) and MB exported (>= 50); `met` true on each row that passes (the rule is OR).
    - R4: distinct IPs (>= 3), window minutes (<= 10).
    - R5: 2xx `/admin` calls by a non-admin role (>= 1).
  - Tests in `tests/engine/explain.test.ts` against DETECTION §4: A gives R1 12 / 8 users / 50 s, R2 2 min, R3 3 requests / 60 MB; B gives R4 3 IPs / 8 min, R5 2 calls, R3 6 requests / 72 MB.
- ui: each storyboard card shows the rows as "observed vs threshold" (a small bar or chip, met = check icon + text, never colour alone) plus `RULE_CONDITION` as a tooltip or a muted line.

## H5 Play demo (ui only)
- A "Play demo" button in the top bar and `?demo=1` on `/` auto-start the whole DEMO.md path: select A, Simulate, wait for active-breach, expand card 1, Copy Nginx rule, Contain, let the 403 stream run about 6 s, select Normal, Run Stress Test, end on all-clear.
- A one-line caption bar narrates each beat; every number in it is read from state (e.g. "Stage 1 dropped {droppedPct}% in {stage1Ms} ms"). Any user click stops autoplay. Audit rows are written as usual (actor `system` for autoplay actions).

## H6 Real web-server log upload (engine -> ui)
- engine, `src/data/parse.ts`: also accept Nginx/Apache **combined** and **common** log format, detected by content (any filename, e.g. `access.log`, `.log`, `.txt`). Map ip, `$remote_user` (`-` = none), time to ISO UTC, method, path, status, bytes (`-` = 0), user agent. Ids `L-000001`. Skip lines whose method is not an `HttpMethod` and malformed lines; if no valid line remains, throw the usual one-line error. 2 MB cap unchanged.
- engine: `export function toAccessLog(events: LogEvent[]): string` (combined format, user in `$remote_user`).
- Tests: scenario A -> `toAccessLog` -> `parseUpload` -> `detect` gives the same hits (3), flagged (16) and chains (1) as the JSON path; malformed-only file throws; mixed file skips bad lines.
- ui: upload accepts `.log` / `.txt`; a "Sample access.log" download link next to Upload, generated in the browser from scenario A with `toAccessLog` (audit row). Tooltip states the limit honestly: rules correlate on user or API key, so plain IP-only logs mostly show all-clear.

## H7 MITRE ATT&CK kill-chain strip (ui only)
- Above the storyboard: the 14 Enterprise ATT&CK tactics in order (Reconnaissance ... Impact), the ones in the chain's `assessment.mitre` highlighted with their technique ids. Taxonomy names are a static list, not figures. Compact on phone (only the hit tactics).

## H8 Attacker pivot (respond -> ui; stretch, cut at 13:40 if not green)
- respond, `src/respond/pivot.ts`: `export function pivotStream(chain: AttackChain, events: LogEvent[]): { delayMs: number; event: LogEvent }[]`.
  - Only for chains with an R1 step; otherwise return `[]`.
  - New IP: the first address in the attacker's /24 (DETECTION §1 ranges) that does not appear in `events`.
  - 12 failed logins (`POST /login`, 401) cycling over `chain.entities.users` (>= 5 distinct), `ts` = `chain.endTs` + 2 min + n * 800 ms (dataset time, so correlation sees them), `delayMs` = n * 800 for display, ids `P-001`...
  - Tests: `detect(events ∪ pivot)` on A keeps 1 chain, now 4 steps, the new step is R1 on the new IP; `buildPlan` on that chain lists both attacker IPs; B returns `[]`.
- ui: in the contained state, a secondary button "Attacker switches IP". Pivot events drip into the feed as `401` (not blocked). After the last one, re-run `detect` in the browser on events + pivot events, replace stats/hits/chains (assessment reused by chain id), recompute plans, set status back to `active-breach` with a banner "Attacker moved to {ip}: step {n} added". Contain again: plan has both IPs, the 403 stream resumes. Audit rows for both.

## H9 Exec summary + README (respond -> ui; coordinator)
- respond, `src/respond/brief.ts`: `export function buildBrief(input: Parameters<ReportFn>[0]): string`: at most 5 plain-text lines for Slack/KakaoTalk, no Markdown tables: headline (risk score + scenario), what happened (step titles in order), who (IPs, users or keys), status (contained or not, from `audit`), next action. Every number from the input. Tests.
- ui: "Copy summary" button in the drawer next to Download report; audit row.
- coordinator (after freeze): README with a Mermaid architecture diagram, a "numbers our tests prove" table (DETECTION §4), demo GIF, the four links, credits.

## Ownership (unchanged, DECISIONS §6)
| Lane | Round 2 files |
|---|---|
| engine | `src/engine/explain.ts`, `src/data/parse.ts`, `tests/engine/**` |
| respond | `src/respond/brief.ts`, `src/respond/pivot.ts`, `tests/respond/**` |
| ui | `src/components/**`, `src/state/**`, `src/app/globals.css` (calls engine/respond only through `src/state/source.ts`) |
| coordinator (main) | this file, README, SPEC/CLAUDE date fixes, merges, deploy |
