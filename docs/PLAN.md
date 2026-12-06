# Plan for event day (2026-12-06; superseded by DECISIONS D18 and docs/ROUND2.md)

Relative times (T+0 .. T+120) plus a post-freeze block. Lanes and files: `docs/DECISIONS.md` §4-§6. What "done" means: `docs/SPEC.md`. Each lane runs `/verify` before every merge, staggered so that two lanes don't run it at once (memory guard, DECISIONS §9).

## Wall clock
- Latest safe start is **11:30 AM**. Lunch (12:30-1:15) falls after the T+60 sync: the first deploy builds while we eat, and coding resumes at 1:15.
- With an 11:30 start: T+60 = 12:30, lunch, T+60 resumes 1:15, T+105 freeze = 2:00, T+120 = 2:15, post-freeze 2:15-3:45, submit by **3:45 PM** (closes 4:00).
- An earlier start shifts everything earlier. Lunch then sits wherever it lands, and the 90-minute post-freeze block never shrinks.

## T+0 to T+10: runbook (main only)
Coordinator session on `main` runs DECISIONS §8: scaffold in scratch, rsync, install vitest and the Anthropic SDK, npm scripts, paste `src/types.ts`, `/verify`, commit, push, create the `engine` / `ui` / `respond` worktrees from that commit (= `harness-v1` + scaffold).
Other lanes meanwhile only read: CLAUDE.md, their SPEC section, DETECTION (engine, respond) or DESIGN (ui).

## T+10 to T+35: block 1
| engine | ui | respond |
|---|---|---|
| Seeded generator for 3 scenarios incl. decoys; commit JSON; wire `/api/analyze` (`detect`, `assess`, `economics`) | Copy DESIGN tokens into `globals.css`; page shell with 4 zones | `src/ai`: prompt and structured-output schema for `AiAssessment` |
| R1-R5 + correlation in `src/engine` | `src/mocks` `AnalyzeResponse` for A, B, Normal | Cached `AiAssessment` JSON for A and B (DETECTION §4); `EconomicsFn` per DETECTION §5 + tests |
| Tests: exact counts for A, B, Normal | Log feed with `Raw | Signal`; funnel from `stats` | `AssessFn`: live call, 4 s timeout, cache fallback; tests |

## T+35: sync 1 (about 10 min)
Merge into `main` in order engine, respond, ui; each lane then merges `main` back. Engine's `/api/analyze` returns real Stage 1, and Stage 2 comes through `AssessFn`. The ui switches from mocks to the API for scenario A.

## T+35 to T+60: block 2
| engine | ui | respond |
|---|---|---|
| Fix integration issues from sync 1 | Storyboard cards (1..6 steps), expand to raw logs; re-run `detect` in the browser and show its `stage1Ms` (D17) | `PlanFn` (Nginx, WAF, revoke) + tests |
| `src/data/parse.ts` upload parser + tests | Simulate / Run Stress Test drip-feed 2-3 s; status machine | `ReportFn` Markdown + tests |
| Decoy tests, perf test (5k events < 50 ms) | Drag-and-drop upload calling `parse.ts` | `AttackerStreamFn` (1 per 800 ms, 15 s) + tests |

## T+60: sync 2 and first deploy
Merge as at T+35. The user runs the first Cloudflare production deploy from `main` following `docs/DEPLOY.md` (D14). Setting the `ANTHROPIC_API_KEY` Workers secret is optional: it makes the demo live (D4). Claude runs `deploy:preview` only when asked. Lunch follows; after lunch, check the `workers.dev` URL in a private window.

## T+60 to T+85: block 3
| engine | ui | respond |
|---|---|---|
| Fix edge cases found on the deployed build | Containment drawer: rules, copy buttons, Contain, audit list | Check the 403 stream with ui |
| Scenario B and Normal end to end in the UI | 403 BLOCKED rows in feed (H3); all-clear state (H2) | Economics badge data verified against A/B/Normal |
| Help ui with integration bugs | Economics badge (H1); live/cached label | Live Haiku call tried once with a key; cache still default |

## T+85 to T+105: polish
Animations on the funnel and cards, empty and error states, copy text. Merge everything to `main` by T+100; the user redeploys to Cloudflare. Nothing new after T+100.

## T+105: feature freeze
- T+105 to T+120: rehearse DEMO.md twice on the deployed URL with a timer. Fix only blockers, and only on `main`.

## Post-freeze (at least 90 min)
| Min | Task | Who |
|---|---|---|
| 0-10 | Deploy check on the Cloudflare URL: cold load, all 3 scenarios, upload, contain, report download | user + main |
| 10-35 | Record the demo video (one take of DEMO.md, about 3-4 min); upload unlisted to YouTube; this is also the backup video | user |
| 35-65 | 6-slide deck (DEMO.md §Deck), export PDF | user + any session |
| 65-75 | README: fill the 4 links and credits; make sure judges can open the repo | claude-md lane or main |
| 75-85 | Submit the 4 links; open each from a phone | user |
| 85-90+ | Buffer | |

## Cut list (in this order, if behind at T+60)
1. Drag-and-drop upload (keep the parser and its tests)
2. Live AI call (cache only, label stays)
3. Card animations
4. WAF rule (keep Nginx + revoke)
Never cut: Simulate, the funnel, storyboard, Contain with the 403 stream, Run Stress Test, the economics badge.
