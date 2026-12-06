# Clickable prototype (D16)

The visual and interaction spec for the `ui` lane. It is a guide only: plain HTML/CSS/JS with fake data shaped like `docs/CONTRACT.md` and counts from `docs/DETECTION.md`. There is no build step, and the event app never imports it.

## Open it
- Offline: double-click `index.html`. No network is needed: there is no CDN, and fonts fall back to system fonts.
- Over HTTP, which some browsers need before they allow the clipboard: run `python3 -m http.server 8765` in this folder, then open http://127.0.0.1:8765/
- Stage or recording mode: add `?demo=1`. It hides the prototype strip and the scrollbars.

## Demo path
1. Cred Stuffing → Exfil is selected. Press **Simulate Attack** (or Space). The feed drip-fills in 2.5 s.
2. The funnel collapses: 1,240 → 16 flagged (98.7% dropped) → 1 chain. The feed switches to Signal.
3. The storyboard shows 3 step cards, each expandable to its raw logs, plus the impact text, MITRE chips, risk dial and the `cached` label.
4. The economics badge leads with the ratios, computed with DETECTION.md §5.
5. In the drawer, copy the Nginx, WAF or revoke commands, then **Contain Threat** (or C). Red flips to green, an audit row is added, and 18 attacker requests show up as `403 BLOCKED` (1 every 800 ms for 15 s).
6. **Download incident report (.md)**.
7. Normal Traffic (key 3) → **Run Stress Test**: ALL CLEAR, 0 chains, the decoys that stayed silent, AI not called.

Keys: `1` `2` `3` pick a scenario · `Space` simulate · `C` contain · `R` reset (same as the ↺ Reset button next to the brand).

## Files
- `index.html`
- `css/app.css`: the DESIGN.md §3 tokens as CSS variables
- `js/data.js`: seeded fake datasets, the economics formula and the attacker stream
- `js/app.js`: the state machine, driven by `IncidentStatus`

## Cloudflare preview
`wrangler.jsonc` serves this folder as Workers static assets under the name `signal-in-the-noise-demo`. `.assetsignore` stops the config and this README from being served. Deploying is a user action (D14).
