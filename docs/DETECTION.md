# Detection (Stage 1) and economics

Owner: `engine` implements the rules; `respond` implements the economics. Types come from `docs/CONTRACT.md` (`RuleId`, `RuleHit`, `AttackChain`, `Stage1Stats`, `Economics`). Product decisions are in `docs/DECISIONS.md`; this file only defines rules, numbers and expected outputs. Every number below is asserted by a unit test in `tests/engine/` or `tests/respond/`.

## 1. Ground rules
- Rules read `LogEvent.ts` only. Never `Date.now()` or wall clock. The 2-3 s drip-feed on screen is display timing and does not change what the rules see.
- `detect(events)` (a `DetectFn`) is pure and deterministic: same input, same output, same ids. Sort by `ts` then `id` first.
- Windows are sliding and inclusive: an event at exactly `start + window` is inside.
- Synthetic IPs only: documentation ranges `192.0.2.0/24` (normal users), `198.51.100.0/24` (scenario B attacker), `203.0.113.0/24` (scenario A attacker), plus `10.0.0.0/8` for internal services.
- Perf budget: `detect` on 5,000 events in under 50 ms (test). `stage1Ms` is measured with `performance.now()` around `detect`; which measurement is displayed is set by D17 (next bullet).
- Cloudflare Workers caveat (D14): inside a Worker the clock does not advance during pure CPU work, only across I/O. So `performance.now()` around `detect` on the server can read 0 ms. Fix (D17): because `detect` is pure, the browser also runs it on the same events and shows that measured `stage1Ms`. Never substitute a constant.

## 2. Rules
| RuleId | Entity | Fires when | `eventIds` of the hit |
|---|---|---|---|
| `R1_CRED_STUFFING` | ip | >= 10 failed logins (`POST /login`, status 401) from one IP within 60 s, AND >= 5 distinct `user` values among them | the failed logins inside the firing window |
| `R2_SUSPICIOUS_LOGIN` | user | a successful login (`POST /login`, status 200) from an IP that has an R1 hit whose `lastTs` is <= 15 min before it | the successful login event |
| `R3_BULK_EXPORT` | user, else sessionId, else apiKey | `GET` on a path starting `/export`, 2xx, by one principal within 5 min: >= 20 requests OR total `bytes` >= 50,000,000 | the export events inside the window |
| `R4_KEY_ABUSE` | apiKey | one `apiKey` seen from >= 3 distinct IPs within 10 min | every event of that key inside the window |
| `R5_PRIVESC` | user, else apiKey | a request with 2xx to a path starting `/admin` by a principal whose `role` is known and not `admin` (no role, e.g. from an access log, never fires) | each such event |
| `R6_PATH_SCAN` (Round 3) | ip | one IP gets >= 15 responses with status 404 or 403 on >= 15 distinct paths within 60 s | the probe responses inside the window |
| `R7_INJECTION` (Round 3) | ip | >= 3 requests from one IP within 5 min whose path or query (case-insensitive, URL-decoded once) matches SQL injection, path traversal or script injection patterns | the matching requests inside the window |
| `R8_BRUTE_FORCE` (Round 3) | user | >= 8 failed logins (`POST /login`, 401) on one `user` from one IP within 5 min | the failed logins inside the window |

R6 and R7 need only an IP and a URL, so they also fire on a plain Nginx or Apache access log.

Notes:
- R2 deliberately has no "new IP for this user" clause. A travelling user is normal and must not alert (see decoys).
- One `RuleHit` per (rule, entity, non-overlapping window). If a window keeps extending, it stays one hit with a later `lastTs`.
- A hit alone is a "watch": it counts toward `flagged` but makes no chain and does not call the AI.

## 3. Correlation into chains
1. For each hit, collect the entity values of its events: IPs, users, apiKeys, sessionIds.
2. Two hits are linked when they share any entity value AND their time ranges are within 30 min of each other.
3. A chain is a connected group of >= 2 linked hits. Steps are the hits ordered by `firstTs` (`index` from 1). `steps.length` is between 1 and 6. If more, keep the first 6 and log a warning in the test.
4. `Stage1Stats.flagged` = distinct event ids across all hits. `dropped = raw - flagged`. `droppedPct = round1(dropped / raw * 100)`. `chains` = number of chains.

Step titles (`ChainStep.title`): R1 "Credential stuffing", R2 "Login from attacker IP", R3 "Bulk data export", R4 "API key used from many IPs", R5 "Privilege escalation".

## 4. Expected results (tests assert every number)
### Scenario A: `cred-stuffing`, Credential Stuffing -> Data Exfil
- raw **1,240** = 1,224 background + 16 attack events.
- R1: IP `203.0.113.7`, **12** failed logins across **8** users within 50 s.
- R2: user `m.chen` logs in successfully from `203.0.113.7`, 2 min after the last failure. **1** event.
- R3: `m.chen` exports `/export/customers.csv`, `/export/invoices.csv`, `/export/contacts.csv`, 20,000,000 bytes each (60 MB total) within 3 min. **3** events.
- Output: hits **3**, flagged **16**, dropped **1,224**, droppedPct **98.7**, chains **1**, steps [R1, R2, R3].
- Cached Stage 2 (for `src/ai` fallback): MITRE T1110.004 Credential Stuffing (Credential Access), T1078 Valid Accounts (Initial Access), T1567 Exfiltration Over Web Service (Exfiltration); riskScore **92**.

### Scenario B: `api-key-abuse`, API Key Abuse -> PrivEsc
- raw **1,180** = 1,166 background + 14 attack events.
- R4: key `key_ci_7f3a` (role `service`) used from `198.51.100.23`, `.24`, `.25` within 8 min, 2 requests each. **6** events. The key's normal CI traffic from `10.0.4.12` never falls inside this window.
- R5: the same key calls `PUT /admin/users/u-1042/role` and `POST /admin/users` with status 200. **2** events.
- R3: the same key runs 6 `GET /export/*` requests of 12,000,000 bytes each (72 MB) within 4 min. No user or session on those events, so the entity is the apiKey. **6** events.
- Output: hits **3**, flagged **14**, dropped **1,166**, droppedPct **98.8**, chains **1**, steps [R4, R5, R3].
- Cached Stage 2: T1552.001 Credentials In Files (Credential Access), T1078.004 Cloud Accounts (Initial Access), T1098 Account Manipulation (Persistence), T1567 Exfiltration Over Web Service (Exfiltration); riskScore **88**.

### Scenario C: `normal`, 100% Normal Traffic ("Run Stress Test")
- raw **1,050**. Output: hits **0**, flagged **0**, dropped **1,050**, droppedPct **100.0**, chains **0**, assessments **[]** (AI not called).
- Decoys it must contain (each one is just under a threshold; one test per decoy proves it stays silent):

| Decoy | Data | Why it stays silent |
|---|---|---|
| Office NAT | `192.0.2.50` used by 25 users; 3 typo failures by 3 users within 60 s | 3 < 10 failures (R1) |
| Forgotten password | user `j.park`: 4 failures then success from home IP within 6 min | R1 needs >= 10 and 5 users; no R1 hit, so no R2 |
| Travelling user | `a.silva` logs in from a never-seen IP, no failures | R2 needs a prior R1 hit on that IP |
| Real admin | `role: admin` calls `PUT /admin/users/u-2001/role`, 200 | R5 ignores admins |
| Big legit export | `finance.lee` exports 45,000,000 bytes in one request | 45 MB < 50 MB, 1 < 20 requests (R3) |
| Routine exports | 2 other users, 1 small export each | far below R3 |
| CI key on two IPs | `key_ci_7f3a` from `10.0.4.12` and a developer laptop within 10 min | 2 < 3 IPs (R4) |
| Nightly cron burst | service `svc-sync` sends 60 `GET /api/sync` in 1 min | no rule watches `/api/sync` |
| Crawler 404s | 30 `GET` 404s from one IP | no rule watches 404s |

- The same decoys are also mixed into the background traffic of A and B, so they test the rules there too.

### Scenario M: `mixed`, the one sample log (Round 3; `tests/engine/mixed.test.ts`)
- raw **3,500** (prefix `M-`, seed 4404). Output: hits **9**, flagged **85**, dropped **3,415**, droppedPct **97.6**, chains **3**, watch hits **1**.
- Hits per rule: R1 1, R2 1, R3 2, R4 1, R5 1, R6 1, R7 1, R8 1.
- chain-1 [R1, R2, R3] (12 / 1 / 3 events): `203.0.113.7`, `m.chen`. Same hits as scenario A. Cached riskScore **92**: blocked automatically.
- chain-2 [R4, R5, R3] (6 / 2 / 6 events): `key_ci_7f3a`, `198.51.100.23`-`.25`. Same hits as scenario B. Cached riskScore **88**: needs approval.
- chain-3 [R6, R7] (40 / 6 events): `203.0.113.66` probes 40 paths in 47 s, then sends 6 injection attempts within 2 min. Cached riskScore in the 70s (respond): needs approval.
- Watch: R8 on `o.adeyemi`, **9** failed logins from `198.51.100.77` in 3 min, no success. No chain, never sent to the AI.
- Stage 2 sees 16 / 14 / 46 flagged events for the three chains.
- As an access log (`toAccessLog` -> `parseUpload` -> `detect`): chains **2** (chain-1 and the R6 -> R7 chain) plus the R8 watch. Chain-2 drops out because a key and a role cannot be carried in an access log.
- All nine decoys are in the background and stay silent. Scenarios A, B and Normal are unchanged.

### Upload
- Parsed by `src/data/parse.ts` (D7). With no chain, the UI shows the all-clear state. Not asserted beyond "does not crash and returns valid `Stage1Stats`".
- A chain with no cached entry (any upload): `assess` builds the fallback from the chain itself: impact from the step summaries, the MITRE tags listed above for those rules, `riskScore = min(95, 60 + 10 * steps)`, `source: 'cache'`.

## 5. Economics badge (H1, D5), implemented by `respond` as `EconomicsFn`
Price constant (put in `src/respond/economics.ts`):
```ts
// gemini-3.1-flash-lite, Gemini API paid tier, text input. One flat rate (no long-prompt tier).
// Source: Google AI Studio pricing page (aistudio.google.com/docs/pricing), read 2026-12-06.
export const GEMINI_FLASH_LITE = { inPerMTok: 0.25, outPerMTok: 1.50 };
```
Method (all estimates, badge says "est."):
- Tokens per event = `ceil(JSON.stringify(event).length / 4)`, which is about 55 for a typical event.
- Without filter: input = all raw events + 400 prompt tokens; output = 800.
- With filter: input = the flagged events + 60 per chain step + 400; output = 400. With 0 chains: 0 tokens, $0, and the badge says "AI not called".
- USD = input x in-price + output x out-price.
- Seconds = 0.6 + input / 20,000 + output / 150 (fixed overhead + prefill + generation; a planning heuristic, not a measurement). The live `stage2Ms` is shown separately and is real.
- `pricingNote` = "gemini-3.1-flash-lite at $0.25 / $1.50 per 1M tokens (paid tier), price as of 2026-12-06".
- Scenario A, roughly: without filter about 71,000 tokens in, about $0.019, about 9.4 s; with filter about 1,330 tokens in, about $0.00093, about 3.4 s. That is about 54x fewer input tokens and about 20x cheaper. The test asserts that the formula gives these values within 10%, not exact cents.
- At Flash-Lite prices the absolute numbers are fractions of a cent. The badge should therefore lead with the computed ratios (for example "54x fewer tokens, 20x cheaper").
