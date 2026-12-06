// respond: Noise-Shield economics badge (DETECTION §5). All figures are estimates.
import type { CostEstimate, EconomicsFn, LogEvent } from "@/types";

// gemini-3.1-flash-lite, Gemini API paid tier, text input. One flat rate (no long-prompt tier).
// Source: Google AI Studio pricing page (aistudio.google.com/docs/pricing), read 2026-12-06.
export const GEMINI_FLASH_LITE = { inPerMTok: 0.25, outPerMTok: 1.50 };

export const PROMPT_TOKENS = 400;
export const TOKENS_PER_STEP = 60;
export const OUT_TOKENS_RAW = 800;
export const OUT_TOKENS_FILTERED = 400;

export const PRICING_NOTE = `gemini-3.1-flash-lite at $${GEMINI_FLASH_LITE.inPerMTok.toFixed(2)} / $${GEMINI_FLASH_LITE.outPerMTok.toFixed(2)} per 1M tokens (paid tier), price as of 2026-12-06`;

export const eventTokens = (e: LogEvent): number => Math.ceil(JSON.stringify(e).length / 4);

export function estimate(events: number, inTok: number, outTok: number): CostEstimate {
  return {
    events,
    estTokens: inTok,
    estUsd: (inTok * GEMINI_FLASH_LITE.inPerMTok + outTok * GEMINI_FLASH_LITE.outPerMTok) / 1_000_000,
    estSeconds: 0.6 + inTok / 20_000 + outTok / 150,
  };
}

const ZERO: CostEstimate = { events: 0, estTokens: 0, estUsd: 0, estSeconds: 0 };

export const economics: EconomicsFn = ({ events, hits, chains }) => {
  const rawTok = events.reduce((s, e) => s + eventTokens(e), 0);
  const withoutFilter = estimate(events.length, rawTok + PROMPT_TOKENS, OUT_TOKENS_RAW);
  if (chains.length === 0) return { withoutFilter, withFilter: { ...ZERO }, pricingNote: PRICING_NOTE };

  const flaggedIds = new Set(hits.flatMap((h) => h.eventIds));
  const flagged = events.filter((e) => flaggedIds.has(e.id));
  const steps = chains.reduce((s, c) => s + c.steps.length, 0);
  const inTok = flagged.reduce((s, e) => s + eventTokens(e), 0) + TOKENS_PER_STEP * steps + PROMPT_TOKENS;
  return { withoutFilter, withFilter: estimate(flagged.length, inTok, OUT_TOKENS_FILTERED), pricingNote: PRICING_NOTE };
};
