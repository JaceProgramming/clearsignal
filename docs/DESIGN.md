# Design system: Signal in the Noise

Owner: `design`. Consumers: the `ui` lane, and `respond` for the user-facing strings it generates.
Precedence: `docs/DECISIONS.md` > `docs/CONTRACT.md` > this file. If this file contradicts either of those, they win. Raise the conflict with `signal-in-the-noise-bf`.
Visual spec: **`docs/design/prototype/`** (D16) is the clickable prototype that `ui` copies on the day: plain HTML/CSS/JS, the same tokens as CSS variables, fake data shaped like `docs/CONTRACT.md` and counts from `docs/DETECTION.md`. `docs/design/reference.html` is the earlier static Tailwind-CDN sketch, kept only for the Tailwind class names; where the two differ, the prototype wins. The app imports neither, and takes every number from the engine (D1).

## 1. Principles
1. **One loud thing at a time.** Each state has a single focal element: Raw counter (streaming), then funnel collapse (analyzing), then chain cards plus the red badge (active-breach), then the green badge (contained). Everything else stays at rest.
2. **Never colour alone.** Every status = colour + icon + UPPERCASE label. This holds up for colour-blind judges and washed-out projectors.
3. **Noise recedes, signal stands out.** Noise rows are grey and quiet. Flagged rows get an amber left bar. Attacker rows get red chips. Blocked rows get green chips.
4. **Honest numbers.** Computed values only. Estimates say "est.", and the AI source label (`live` / `cached`) is always visible (D4).
5. **No page scroll at 1440×900 or 1920×1080.** Columns scroll on their own; the Contain button never scrolls out of view.

## 2. Layout
```
┌──────────────────────────── TopBar (funnel row) ────────────────────────────┐
│ Brand │ ScenarioPicker+Upload │ [Simulate] │ FunnelBar │ EconomicsBadge      │
├───────────────┬──────────────────────────────────┬───────────────────────────┤
│ LogFeed       │ Storyboard                       │ ContainmentDrawer         │
│ Raw|Signal    │ ChainHeader (risk, MITRE, impact)│ StatusBadge               │
│ rows…         │ Step 1 → Step 2 → … (1..6)       │ ContainButton (pinned)    │
│               │ or AllClearPanel                 │ rules / revoke / report   │
│               │                                  │ BlockedCounter · AuditLog │
└───────────────┴──────────────────────────────────┴───────────────────────────┘
```
| Viewport | Top row | Columns (feed / story / drawer) | Gutter | Page padding |
|---|---|---|---|---|
| 1440×900 laptop (base) | `auto`, ~136px | `440px minmax(0,1fr) 380px` (feed needs room for time · ip · request · `403 BLOCKED`) | 12px (`gap-3`) | 16px |
| ≥1800px (1920×1080 projector / recording) | `auto`, ~168px | `minmax(0,30fr) minmax(0,42fr) minmax(0,28fr)` (plain `fr` lets a long WAF rule widen the drawer) | 16px (`gap-4`) | 20px |
| <1280px | not supported: show "Best viewed at ≥1280px wide" bar | | | |

- Page: `h-dvh grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden`; columns at 1440: `grid-cols-[440px_minmax(0,1fr)_380px]`. Each column: `min-h-0 flex flex-col`, with a scrollable body (`overflow-y-auto`).
- **Projector scaling:** `html { font-size: 16px }` and `@media (min-width: 1800px) { html { font-size: 18px } }`. Tailwind v4 spacing and type are rem-based, so the whole UI scales about 1.125× with no second layout. Never use px for type.
- Drawer order, top to bottom: StatusBadge, ContainButton (sticky `top-0` inside the drawer scroll), Remediation (Nginx, WAF, revoke), Report, BlockedCounter, AuditLog.

## 3. Tokens (Tailwind v4 `@theme`, D11)
`ui` pastes this block into `src/app/globals.css` at T+0, unchanged, below `@import "tailwindcss";`.
```css
@theme {
  /* surfaces */
  --color-canvas: #0A0E14;      /* page background */
  --color-surface: #111821;     /* column panels */
  --color-surface-2: #18212D;   /* cards, code blocks, hovered rows */
  --color-line: #263241;        /* borders, dividers */
  /* text (contrast on surface) */
  --color-ink: #E8EEF4;         /* 15.3:1 primary */
  --color-ink-muted: #A3B0BD;   /*  8.1:1 secondary */
  --color-ink-faint: #6B7787;   /*  3.9:1 tertiary/meta only, never body */
  /* status */
  --color-noise: #6E7B8C;       /*  4.1:1 deliberately quiet but readable */
  --color-signal: #F5B83D;      /* 10.0:1 amber: flagged events, chain steps */
  --color-signal-bg: #2E2410;
  --color-breach: #FF4D4F;      /*  5.5:1 ACTIVE BREACH, attacker 200 OK */
  --color-breach-bg: #3B0D12;   /*  5.1:1 with breach text */
  --color-contained: #2FD27A;   /* CONTAINED, ALL CLEAR, 403 BLOCKED */
  --color-contained-bg: #0D2E1D;/*  7.5:1 with contained text */
  --color-ai: #4CC3FF;          /*  9.0:1 Stage 2, economics, MITRE */
  --color-ai-bg: #0C2533;

  /* type: wire next/font variables in layout.tsx (Inter, JetBrains_Mono) */
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, monospace;
  --text-num: 3rem;  --text-num--line-height: 1;   /* funnel numbers */
  --text-badge: 1.5rem; --text-badge--line-height: 1.1;

  --radius-card: 0.5rem;

  /* motion */
  --animate-breach-pulse: breach-pulse 1.4s ease-in-out infinite;
  --animate-row-in: row-in 180ms ease-out;
  --animate-blocked-flash: blocked-flash 600ms ease-out;
  --animate-card-in: card-in 300ms ease-out both;
  @keyframes breach-pulse { 0%,100% { box-shadow: 0 0 0 0 rgb(255 77 79 / .55) } 50% { box-shadow: 0 0 0 10px rgb(255 77 79 / 0) } }
  @keyframes row-in { from { opacity: 0; transform: translateY(-4px) } to { opacity: 1; transform: none } }
  @keyframes blocked-flash { from { background-color: rgb(47 210 122 / .35) } to { background-color: transparent } }
  @keyframes card-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
}
html { font-size: 16px; } @media (min-width: 1800px) { html { font-size: 18px; } }
html, body { background: var(--color-canvas); color: var(--color-ink); }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
```
Fonts: `next/font/google` `Inter({ subsets:['latin'], variable:'--font-inter' })` and `JetBrains_Mono({ subsets:['latin'], variable:'--font-jetbrains-mono' })`. They are self-hosted at build time, so venue Wi-Fi doesn't matter.

Type scale (rem at 16px root):
| Role | Classes |
|---|---|
| Log row | `font-mono text-sm` (14px), `tabular-nums` |
| Body | `text-base` |
| Section label | `text-xs font-semibold uppercase tracking-wider text-ink-muted` |
| Card title | `text-xl font-semibold` |
| Status badge | `text-badge font-bold uppercase tracking-wide` |
| Funnel number | `text-num font-bold tabular-nums` |

Shape and depth: cards `rounded-card bg-surface-2 border border-line`. No shadows: they disappear on projectors, so hierarchy comes from surface steps. Status bars are 3-4px (`border-l-4`), never 1px.

## 4. Status model (IncidentStatus → every zone)
State names are the contract's `IncidentStatus`. The table is the single visual spec; components derive their look from `status` plus data.

| status | TopBar / Funnel | LogFeed | Storyboard | Drawer StatusBadge | ContainButton |
|---|---|---|---|---|---|
| `idle` | dashes "—", Simulate enabled | empty hint "Press Simulate Attack to replay 1,240 logs" (count from dataset) | empty hint: chain outline sketch + "No chains yet" | `STANDBY` grey, ○ | hidden |
| `streaming` | Raw counter ticks up; others "—"; Simulate disabled "Replaying…" | rows drip in (row-in), auto-scroll | empty hint | `INGESTING` ai, ◌ spinner | hidden |
| `analyzing` | funnel collapse animates; "Stage 1: {stage1Ms} ms → Stage 2: …" shimmer | Signal rows get amber bars | 2-3 skeleton cards | `ANALYZING` ai, ◌ | disabled |
| `active-breach` | chains tile red "{n} Active Chain(s)"; timings complete; EconomicsBadge visible | attacker rows red `200 OK` chips | ChainHeader + step cards (card-in, staggered 150ms) | `ACTIVE BREACH` red filled, ⚠, breach-pulse | enabled, red: "Contain Threat" (n>1: "Contain {n} Threats") |
| `contained` | chains tile green "{n} Contained" | attacker stream rows `403 BLOCKED` green (blocked-flash); follow-chip "Following 203.0.113.7" | cards desaturate (`opacity-60 saturate-50`), stamp "CONTAINED hh:mm:ss" | `CONTAINED` green filled, ✓ lock | done: green outline "Contained ✓", disabled |
| `all-clear` | chains tile green "0 chains"; flagged 0 | all rows noise; Signal view shows "No suspicious events" | AllClearPanel | `ALL CLEAR` green outline, ✓ shield | hidden |

Row variant precedence (LogRow), first match wins:
1. `blocked`: status 403 from the attacker stream. Green left bar, green chip `403 BLOCKED`, animated with blocked-flash.
2. `attacker`: ip ∈ chain `entities.ips`. Red left bar, red chip `{status}`.
3. `signal`: id ∈ any `RuleHit.eventIds`. Amber left bar, ink text.
4. `noise`: noise-coloured text, no bar.
5. Modifier `highlighted`: the row is linked from an expanded step card. `bg-signal-bg` plus an outline.

Raw | Signal (D2): **Raw** shows every row. **Signal** shows only blocked, attacker and signal rows. The feed switches to Signal automatically when Stage 1 finishes (the flood collapses to the flagged rows) and stays there through Contain, so the 200→403 change is the only thing moving. The presenter can switch back to Raw at any time.

## 5. Components
Props use contract types (`@/types`). Store-level names are suggestions for `ui`.

| Component | Props | States / notes |
|---|---|---|
| `TopBar` | composes the five below | single row; wraps nothing; brand is "Signal in the Noise" + small mark |
| `ScenarioPicker` | `scenario: ScenarioId`, `onSelect`, `onUpload(file)`, `uploadError?: string`, `disabled` | segmented: "Cred Stuffing → Exfil", "API Key Abuse → PrivEsc", "Normal Traffic", "Upload…". Upload: idle / drag-over (dashed ai border) / parsing / error (one line, breach text, D7) / loaded (shows filename + count) |
| `SimulateButton` | `scenario`, `status`, `onRun` | label per D8: "▶ Simulate Attack" / "▶ Run Stress Test"; disabled while streaming/analyzing ("Replaying…" / "Analyzing…"); after a run: "↻ Replay". A small "↺ Reset" next to the brand returns to idle (demo rehearsal) |
| `FunnelBar` | `status`, `stats?: Stage1Stats`, `stage2Ms?`, `aiSource?` | three tiles RAW → FLAGGED (with "{droppedPct}% dropped") → CHAINS, proportional bar under them, timings line below |
| `EconomicsBadge` | `economics?: Economics` | hidden until stats exist. **Lead with the computed ratios** (DETECTION §5): headline "~{tokens ratio}× fewer tokens · ~{usd ratio}× cheaper" (ai, bold). Then two rows: "All {events} logs → AI · {k} tok · ${usd}" (muted, struck-through) / "Rules first: {events} events → AI · {k} tok · ${usd}" (ink). `withFilter.estTokens === 0` → headline "AI not called · 0 tokens". Tooltip: `pricingNote` + latency estimates. Absolute dollars are fractions of a cent; never show the brief's "$0.45 / 18 s" |
| `LogFeed` | `rows`, `mode: 'raw'\|'signal'`, `onMode`, `followIp?` | header: "LOG STREAM", live count, Raw\|Signal control. Keep ≤150 rows in the DOM (newest on top) |
| `LogRow` | `event: LogEvent`, `variant`, `highlighted?` | grid: time `HH:MM:SS.mmm` · ip · method · path (truncate) · status chip · bytes. Height 28px |
| `Storyboard` | `status`, `chains: AttackChain[]`, `assessments: AiAssessment[]`, `containedAt?` | lists chains stacked (D9); renders `AllClearPanel` for all-clear |
| `ChainHeader` | `chain`, `assessment?` | "CHAIN 1 · {first step title} → {last step title}", RiskDial (0-100, ≥70 breach, 40-69 signal, else ink-muted), MITRE chips (ai), impact text (2-4 sentences), `AiSourceTag` |
| `ChainCard` | `step: ChainStep`, `last: boolean`, `expanded`, `onToggle` | number disc (amber), title, summary, ts, rule chip (`R1_CRED_STUFFING`), "Show {eventIds.length} linked logs ▾" → inline mono rows (max 8 + "+N more"). Connector arrow between cards. Layout: vertical stack (1..6 steps fits without horizontal scroll) |
| `AllClearPanel` | `stats: Stage1Stats` | shield ✓, "ALL CLEAR", "{raw} events analysed · {flagged} flagged · 0 chains", "0 false positives on 100% normal traffic", a two-column ✓ list of the decoys that stayed silent (DETECTION §4 table), "AI not called · $0 est.". Benign stress-test hook |
| `ContainmentDrawer` | `status`, `plans: RemediationPlan[]`, `audit: AuditEntry[]`, `blockedCount`, `onContain`, `onReport` | see drawer order §2 |
| `StatusBadge` | `status` | full-width block, 64px tall; labels in §4 |
| `ContainButton` | `status`, `count`, `onContain` | 56px tall, full width; pending state 300ms "Containing…" |
| `CodeBlock` | `label`, `code` | mono `text-sm`, `bg-canvas`, Copy → "Copied ✓" for 1.5s |
| `ReportButton` | `onDownload` | "⇩ Download incident report (.md)"; enabled in active-breach and contained |
| `BlockedCounter` | `count` | "Blocked requests" + big green number; visible only in contained |
| `AuditLog` | `entries: AuditEntry[]` | newest first; `hh:mm:ss` wall clock · actor chip · action · detail |
| `AiSourceTag` | `source: 'live'\|'cache'`, `stage2Ms`, `model?` | always visible when an assessment exists: "● live · gemini-3.1-flash-lite · 1.1 s" (ai) or "● cached · 4 ms" (ink-muted). Never hidden |

Copy strings (use exactly): `STANDBY`, `INGESTING`, `ANALYZING`, `ACTIVE BREACH`, `CONTAINED`, `ALL CLEAR`, `200 OK`, `403 BLOCKED`, `Simulate Attack`, `Run Stress Test`, `Contain Threat`, `est.`.

## 6. Motion (CSS + Tailwind keyframes only; no animation library)
| Moment | Spec |
|---|---|
| Drip-feed (streaming) | Total ≈2.5s, independent of dataset size: `batch = ceil(raw / (2500/16))` rows per `requestAnimationFrame`. Render only the newest 150 rows; the Raw counter shows the true total. No per-row animation during the drip (at ~500 rows/s rows would never finish fading in); `animate-row-in` only for slow arrivals (<10 rows/s) |
| Funnel collapse (analyzing) | Proportion bar width 100% → `max(flagged/raw, 1.5%)` over 600ms `ease-out`; FLAGGED and CHAINS count up over 600ms (rAF tween); starts when the drip ends |
| Chain cards | `animate-card-in`, `animation-delay: index*150ms` |
| Breach badge | `animate-breach-pulse`; the only infinite animation on screen |
| Contain flip | t=0: badge crossfades red→green (`transition-colors duration-[400ms]`), icon ⚠→✓, label swap. t=300ms: chains tile and cards go green/desaturate. Draws the eye from right to left |
| 200→403 | Each stream event (D10: every 800ms for 15s) enters with `animate-blocked-flash`; BlockedCounter ticks in the same frame |
| Reduced motion | global rule in §3 removes animation; colour and label changes remain |

## 7. Creativity hooks: where they live
1. **Noise-Shield economics**: TopBar, right of the funnel, always in frame during the pitch. Struck-through "without" row next to the ai-blue "with" row.
2. **Benign stress test**: "Normal Traffic" + "Run Stress Test" → `AllClearPanel` fills the centre, funnel shows 0 chains in green, drawer shows `ALL CLEAR`.
3. **200→403 stream**: LogFeed auto-switches to Signal and shows the follow chip; red `200 OK` attacker rows give way to green `403 BLOCKED` rows; drawer counter mirrors them.

## 8. Legibility (back of room + YouTube)
- Minimum sizes: 14px mono / 16px UI at 1440; ×1.125 at ≥1800. Funnel numbers ≥48px; status badge ≥24px.
- Meaning never rides on 1px lines or light weights. Status text weight ≥600; bars 3-4px. YouTube compression smears anything thinner.
- Contrast: body ≥7:1; noise rows ~4:1 by design; status text ≥5:1 on its own background (values in §3).
- Recording: 1920×1080 browser window at 100% zoom, so the ≥1800px rules apply. Hide bookmarks bar, enlarge the cursor, dismiss every toast before recording.
- Use only TEST-NET IPs (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`, plus `10.0.0.0/8` for internal services) and `example.test` hosts in data and remediation output.

## 9. Cut order (if UI time runs short, cut from the bottom)
1. StatusBadge + Contain flip (red → green)
2. FunnelBar with computed numbers
3. Storyboard chain cards (+ ChainHeader)
4. LogFeed 403 BLOCKED rows
5. EconomicsBadge
6. Expand step → linked raw logs
7. Reduced-motion polish, follow chip, count-up tweens

## 10. Acceptance checklist for `ui` (screenshot each at 1440×900 and 1920×1080)
- [ ] idle, streaming, analyzing, active-breach, contained, all-clear match §4
- [ ] no page scrollbar; Contain button visible without scrolling
- [ ] every status visible in greyscale (label + icon present)
- [ ] `live`/`cached` tag visible whenever an assessment is shown
- [ ] no hardcoded numbers: change the dataset and every figure changes
