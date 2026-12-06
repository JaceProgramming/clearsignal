// respond: Noise-Shield economics badge (DETECTION §5). All figures are estimates.
import type { CostEstimate, EconomicsFn, LogEvent } from "@/types";

// claude-haiku-5-5, Anthropic first-party API, prompts up to 100K tokens.
// Above 100K input tokens: $0.50 in / $2.50 out per 1M tokens.
// Source: claude-api skill model table (cached 2026-11-03), read 2026-12-06. Re-check on event day.
export const HAIKU_5_5 = { inPerMTok: 0.10, outPerMTok: 0.50, inPerMTokOver100k: 0.50, outPerMTokOver100k: 2.50 };

export const PROMPT_TOKENS = 400;
export const TOKENS_PER_STEP = 60;
export const OUT_TOKENS_RAW = 800;
export const OUT_TOKENS_FILTERED = 400;

export const PRICING_NOTE = `claude-haiku-5-5 at $${HAIKU_5_5.inPerMTok.toFixed(2)} / $${HAIKU_5_5.outPerMTok.toFixed(2)} per 1M tokens, price as of 2026-11-03`;

export const eventTokens = (e: LogEvent): number => Math.ceil(JSON.stringify(e).length / 4);

export function estimate(events: number, inTok: number, outTok: number): CostEstimate {
  const over = inTok > 100_000;
  const inPrice = over ? HAIKU_5_5.inPerMTokOver100k : HAIKU_5_5.inPerMTok;
  const outPrice = over ? HAIKU_5_5.outPerMTokOver100k : HAIKU_5_5.outPerMTok;
  return {
    events,
    estTokens: inTok,
    estUsd: (inTok * inPrice + outTok * outPrice) / 1_000_000,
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
