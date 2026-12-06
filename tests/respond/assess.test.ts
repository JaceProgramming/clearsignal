import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assess, flaggedEvents, setLiveCaller } from "@/ai/assess";
import type { AttackChain } from "@/types";
import { chainA, chainB } from "./fixtures";

beforeEach(() => setLiveCaller(null));
afterEach(() => setLiveCaller(null));

describe("assess: cache path (default, D4)", () => {
  it("scenario A: T1110.004, T1078, T1567, risk 92", async () => {
    const { chain, events } = chainA();
    const a = await assess(chain, events);
    expect(a.chainId).toBe(chain.id);
    expect(a.source).toBe("cache");
    expect(a.mitre.map((m) => m.id)).toEqual(["T1110.004", "T1078", "T1567"]);
    expect(a.mitre.map((m) => m.tactic)).toEqual(["Credential Access", "Initial Access", "Exfiltration"]);
    expect(a.riskScore).toBe(92);
    expect(a.impact.length).toBeGreaterThan(40);
    expect(a.stage2Ms).toBeGreaterThanOrEqual(0);
  });

  it("scenario B: T1552.001, T1078.004, T1098, T1567, risk 88", async () => {
    const a = await assess(chainB(), []);
    expect(a.mitre.map((m) => m.id)).toEqual(["T1552.001", "T1078.004", "T1098", "T1567"]);
    expect(a.riskScore).toBe(88);
    expect(a.source).toBe("cache");
  });

  it("upload chain: built from the chain, risk = min(95, 60 + 10 * steps)", async () => {
    const two: AttackChain = { ...chainB(), id: "u1", scenario: "upload", steps: chainB().steps.slice(0, 2) };
    const a = await assess(two, []);
    expect(a.riskScore).toBe(80);
    expect(a.mitre.map((m) => m.id)).toEqual(["T1552.001", "T1078.004", "T1098"]);
    expect(a.impact).toContain("key_ci_7f3a used from 3 IPs");
    const four: AttackChain = { ...chainB(), scenario: "upload", steps: [...chainB().steps, { ...chainB().steps[0], index: 4 }] };
    expect((await assess(four, [])).riskScore).toBe(95);
  });
});

describe("assess: live path", () => {
  it("only flagged chain events reach the live caller", async () => {
    const { chain, events } = chainA();
    let seen = 0;
    setLiveCaller(async (_c, flagged) => { seen = flagged.length; return { impact: "x", mitre: [], riskScore: 50 }; });
    const a = await assess(chain, events);
    expect(seen).toBe(16);
    expect(flaggedEvents(chain, events)).toHaveLength(16);
    expect(a.source).toBe("live");
    expect(a.model).toBe("gemini-3.1-flash-lite");
    expect(a.riskScore).toBe(50);
  });

  it("falls back to cache on error", async () => {
    setLiveCaller(async () => { throw new Error("boom"); });
    const a = await assess(chainA().chain, []);
    expect(a.source).toBe("cache");
    expect(a.riskScore).toBe(92);
  });

  it("falls back to cache on timeout", async () => {
    setLiveCaller(() => new Promise(() => {}));
    const a = await assess(chainA().chain, [], { timeoutMs: 50 });
    expect(a.source).toBe("cache");
    expect(a.stage2Ms).toBeGreaterThanOrEqual(40);
  });
});
