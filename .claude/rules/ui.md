---
paths:
  - "src/app/**/*.tsx"
  - "src/app/globals.css"
  - "src/components/**"
  - "src/state/**"
  - "src/mocks/**"
---

# UI rules (ui lane)

- Layout, tokens and component states come from `docs/DESIGN.md` and the mockup in `docs/design/`. Tailwind v4: tokens live in `@theme` in `src/app/globals.css` (D11); no hardcoded hex values in components.
- Types come only from `@/types`. Until the engine lands, render from `src/mocks/` (a typed `AnalyzeResponse`), switching to `/api/analyze` with one import change.
- Never hardcode a number shown on screen (D1): counts, percentages, timings and costs come from `AnalyzeResponse`. Exception: the displayed `stage1Ms` is measured in the browser by re-running `detect` (D17).
- Every zone handles all `IncidentStatus` states: idle, streaming, analyzing, active-breach, contained, all-clear. Storyboard renders 1..6 steps and N chains (D9).
- Containment, audit log and the 403 stream are client state in `src/state/` (D6). The 403 stream is driven by respond's `AttackerStreamFn`.
- `"use client"` only where interaction needs it; keep `page.tsx` a thin shell.
- Simulate button label follows the scenario (D8). One `Raw | Signal` segmented control (D2). The `live` / `cached` label is always visible (D4).
- Upload is parsed in the browser with a 2 MB cap; a bad file shows a one-line inline error, never a crash (D7).
- Check in the browser at the lane's dev port before calling a component done; `/verify` must pass.
