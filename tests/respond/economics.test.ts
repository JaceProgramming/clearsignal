import { describe, expect, it } from "vitest";
import { economics, estimate, eventTokens, GEMINI_FLASH_LITE, PRICING_NOTE } from "@/respond/economics";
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

  it("scenario A shape: ~68.6k vs ~1.5k tokens, ~47x fewer and ~19x cheaper (gemini-3.1-flash-lite)", () => {
    const { events, hits, chain, stats } = chainA();
    const econ = economics({ events, stats, hits, chains: [chain] });
    expect(econ.withoutFilter.events).toBe(1240);
    expect(econ.withFilter.events).toBe(16);
    near(econ.withoutFilter.estTokens, 68_600);
    near(econ.withoutFilter.estUsd, 0.0181);
    near(econ.withoutFilter.estSeconds, 9.4);
    near(econ.withFilter.estTokens, 1_500);
    near(econ.withFilter.estUsd, 0.00097);
    near(econ.withFilter.estSeconds, 3.4);
    near(econ.withoutFilter.estTokens / econ.withFilter.estTokens, 47, 0.15);
    near(econ.withoutFilter.estUsd / econ.withFilter.estUsd, 19, 0.15);
    expect(econ.pricingNote).toBe(PRICING_NOTE);
    expect(econ.pricingNote).toContain("gemini-3.1-flash-lite");
  });

  it("0 chains: AI not called, with-filter is all zeros", () => {
    const events = bg(1050);
    const econ = economics({ events, stats: { raw: 1050, flagged: 0, dropped: 1050, droppedPct: 100, chains: 0, stage1Ms: 1 }, hits: [], chains: [] });
    expect(econ.withFilter).toEqual({ events: 0, estTokens: 0, estUsd: 0, estSeconds: 0 });
    expect(econ.withoutFilter.events).toBe(1050);
    expect(econ.withoutFilter.estUsd).toBeGreaterThan(0);
  });

  it("one flat rate: USD = input x in-price + output x out-price", () => {
    expect(estimate(1, 100_000, 0).estUsd).toBeCloseTo((100_000 * GEMINI_FLASH_LITE.inPerMTok) / 1e6, 10);
    expect(estimate(1, 1_000, 400).estUsd).toBeCloseTo((1_000 * GEMINI_FLASH_LITE.inPerMTok + 400 * GEMINI_FLASH_LITE.outPerMTok) / 1e6, 10);
  });
});
