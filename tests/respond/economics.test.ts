import { describe, expect, it } from "vitest";
import { economics, estimate, eventTokens, HAIKU_5_5, PRICING_NOTE } from "@/respond/economics";
import { chainA, bg } from "./fixtures";

const near = (actual: number, expected: number, tol = 0.1) =>
  expect(Math.abs(actual - expected) / expected).toBeLessThanOrEqual(tol);

describe("economics (DETECTION §5)", () => {
  it("token estimate is ceil(json length / 4), about 55 for a typical event", () => {
    const e = bg(1)[0];
    expect(eventTokens(e)).toBe(Math.ceil(JSON.stringify(e).length / 4));
    expect(eventTokens(e)).toBeGreaterThan(45);
    expect(eventTokens(e)).toBeLessThan(70);
  });

  it("scenario A shape: ~68.6k vs ~1.5k tokens, ~47x fewer and ~21x cheaper", () => {
    const { events, hits, chain, stats } = chainA();
    const econ = economics({ events, stats, hits, chains: [chain] });
    expect(econ.withoutFilter.events).toBe(1240);
    expect(econ.withFilter.events).toBe(16);
    near(econ.withoutFilter.estTokens, 68_600);
    near(econ.withoutFilter.estUsd, 0.0073);
    near(econ.withoutFilter.estSeconds, 9.4);
    near(econ.withFilter.estTokens, 1_500);
    near(econ.withFilter.estUsd, 0.00035);
    near(econ.withFilter.estSeconds, 3.4);
    near(econ.withoutFilter.estTokens / econ.withFilter.estTokens, 47, 0.15);
    near(econ.withoutFilter.estUsd / econ.withFilter.estUsd, 21, 0.15);
    expect(econ.pricingNote).toBe(PRICING_NOTE);
    expect(econ.pricingNote).toContain("claude-haiku-5-5");
  });

  it("0 chains: AI not called, with-filter is all zeros", () => {
    const events = bg(1050);
    const econ = economics({ events, stats: { raw: 1050, flagged: 0, dropped: 1050, droppedPct: 100, chains: 0, stage1Ms: 1 }, hits: [], chains: [] });
    expect(econ.withFilter).toEqual({ events: 0, estTokens: 0, estUsd: 0, estSeconds: 0 });
    expect(econ.withoutFilter.events).toBe(1050);
    expect(econ.withoutFilter.estUsd).toBeGreaterThan(0);
  });

  it("uses the over-100K tier above 100,000 input tokens", () => {
    expect(estimate(1, 100_000, 0).estUsd).toBeCloseTo((100_000 * HAIKU_5_5.inPerMTok) / 1e6, 10);
    expect(estimate(1, 100_001, 0).estUsd).toBeCloseTo((100_001 * HAIKU_5_5.inPerMTokOver100k) / 1e6, 10);
  });
});
