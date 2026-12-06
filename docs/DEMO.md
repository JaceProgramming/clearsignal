# Demo and pitch (4:00)

One continuous flow on the deployed Cloudflare URL, scenario A first. Every number is read off the screen, never memorised: they are computed (D1). The backup is the YouTube recording (D13). If the venue network fails, play it.

## Beat sheet
| Time | On screen | Say (gist) |
|---|---|---|
| 0:00-0:25 | Idle dashboard, scenario A selected, showing the "replay 1,240 logs" hint | "A 3-person IT team gets thousands of log lines an hour. No SOC, no SIEM. The attack is in there somewhere, and nobody will read all of it." |
| 0:25-1:00 | Scenario A, **Simulate Attack**. Events drip in over 2-3 s; the funnel collapses | "Stage 1 is a plain TypeScript rule engine. It drops 98.7% of the noise in a few milliseconds" (read `stage1Ms`). "What's left is one attack chain." |
| 1:00-1:45 | Storyboard: 3 cards. Expand card 1 to its raw logs. AI panel: impact, MITRE, risk | "Only these 3 steps go to the AI (Gemini Flash-Lite), never the raw logs. It explains the impact in plain English, maps MITRE ATT&CK and scores the risk." Point at `stage2Ms` and the `cached` / `live` label. |
| 1:45-2:05 | Economics badge (H1) | "Sending everything to an LLM would cost this much and take this long. Filtering first costs a fraction" (read the ratio). "That's why this runs on a Cloudflare free tier." |
| 2:05-2:45 | Drawer: copy the Nginx rule, click **Contain Threat**. Badge goes from red ACTIVE BREACH to green CONTAINED; the feed shows `403 BLOCKED` rows (H3); download the report | "One click. The attacker is still trying, and you can see them being blocked live. The audit trail and incident report are ready for the boss or the insurer." |
| 2:45-3:10 | Scenario Normal, **Run Stress Test** (H2) | "An alert tool that cries wolf is worse than none. 1,050 normal events, including an office NAT, a forgotten password and a real admin change: 0 alerts, and the AI is never called." |
| 3:10-3:40 | Slide: architecture (rules first, AI second) | "Rules catch the pattern, the AI explains it. Cheap, fast and deterministic, and it still reads like an analyst wrote it." |
| 3:40-4:00 | Slide: close | Who it's for (SMEs and solo devs without a SOC), what's next (real log sources, more rules), thanks. |

## Rehearsal checklist
- Until the real app exists (before T+60 on event day), rehearse on the clickable prototype in `docs/design/prototype/` via its Cloudflare preview (D16). It follows the same path: Simulate, funnel, storyboard, Contain, 403 stream, Run Stress Test. Its numbers are fake, so learn the beats there, not the figures.
- Reload before going on stage: state is client-side, and a reload resets to idle.
- Scenario A is selected before 0:00. The log flood appears when you press Simulate Attack.
- Copy-paste works (the clipboard is allowed on the venue browser).
- Timer: the demo part (0:25-3:10) must fit in 2:45. If over, shorten the AI-panel talk, not the containment beat.
- If the live AI call is slow, the 4 s timeout falls back to cache; keep talking.

## Deck (6 slides, made after freeze)
1. Problem: alert fatigue at SMEs without a SOC (one stat, one sentence)
2. Live demo cue (title only; the demo carries it)
3. Architecture: Stage 1 rules -> Stage 2 AI, funnel numbers
4. What's different: H1 economics, H2 zero false positives, H3 live containment
5. Impact and next steps
6. Team, credits, links (live URL, repo, video)
