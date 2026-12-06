---
paths:
  - "src/engine/**"
  - "src/data/**"
  - "src/app/api/**"
  - "src/ai/**"
  - "src/respond/**"
  - "tests/**"
---

# Engine-side rules (engine and respond lanes)

- Types come only from `@/types` (src/types.ts, locked). Never redeclare or widen a contract type locally; if the contract is wrong, stop and tell the coordinating session.
- `src/engine/**` is pure and deterministic (`DetectFn`): no I/O, no `Date.now()`, no `Math.random()`. Rules use `LogEvent.ts`, never the wall clock. Workers does not advance the clock during pure CPU work, so the displayed `stage1Ms` is measured in the browser by re-running `detect` (D17); `stage2Ms` is measured on the server around the AI call.
- Synthetic data only. Generators in `src/data/` are seeded so every run yields the same counts; commit the generated scenario JSON. No real IPs, names or keys: use documentation ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24) and `example.test` identities.
- Every number the UI shows comes from the engine (D1). Expected counts per scenario live in `docs/DETECTION.md`; each one has a vitest assertion in `tests/engine/` or `tests/respond/`. The Normal Traffic scenario must produce 0 chains.
- Budget: Stage 1 over 1,240 events under 50 ms.
- `/api/analyze` is stateless (D6) and owned by engine. It calls Stage 2 only through `AssessFn`; Stage 2 must resolve within 4 s and fall back to the cached JSON (D4), and is never called when there are no chains.
- The API key is read from `process.env.GEMINI_API_KEY` on the server only. `cloudflare.config.ts` declares it with `bindings.secret()` in dev mode only, so production builds have no key binding. Never log it, never send it to the client, never write it to a file. Model `gemini-3.1-flash-lite`, called with `fetch` (Gemini REST `generateContent`, JSON schema output), `AbortSignal.timeout(4000)`, no retries; any error or timeout returns the cached assessment with `source: 'cache'`.
- Runtime is Cloudflare Workers (workerd), not Node: no `fs`, no native modules, no shared memory between requests.
- Tests: `npm test` (vitest run). One test file per rule plus one end-to-end per scenario.
- Done means `/verify` passes, not "the code looks right".
