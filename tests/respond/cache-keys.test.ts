import { afterEach, describe, expect, it } from "vitest";
import { assessCached, setLiveCaller } from "@/ai/assess";
import { cachedFor, chainKey, RULE_MITRE } from "@/ai/cache";
import { decide } from "@/respond/policy";
import type { AttackChain } from "@/types";
import { asMixed, chainA, chainB, chainScan } from "./fixtures";

afterEach(() => setLiveCaller(null));

describe("cache keyed by rule sequence (ROUND3)", () => {
  it("chainKey joins the step rules in order", () => {
    expect(chainKey(chainA().chain)).toBe("R1>R2>R3");
    expect(chainKey(chainB())).toBe("R4>R5>R3");
    expect(chainKey(chainScan())).toBe("R6>R7");
  });

  it("mixed A chain gets the A answer (92, auto-block)", () => {
    const c = cachedFor(asMixed(chainA().chain));
    expect(c).toEqual(cachedFor(chainA().chain));
    expect(c.riskScore).toBe(92);
    expect(decide(c)).toBe("auto-block");
  });

  it("mixed B chain gets the B answer (88, needs approval)", () => {
    const c = cachedFor(asMixed(chainB()));
    expect(c.riskScore).toBe(88);
    expect(c.mitre.map((m) => m.id)).toEqual(["T1552.001", "T1078.004", "T1098", "T1567"]);
    expect(decide(c)).toBe("needs-approval");
  });

  it("R6>R7 gets its own text, a score in the 70s, T1595 + T1190", () => {
    const c = cachedFor(chainScan());
    expect(c.riskScore).toBeGreaterThanOrEqual(70);
    expect(c.riskScore).toBeLessThan(80);
    expect(decide(c)).toBe("needs-approval");
    expect(c.mitre.map((m) => m.id)).toEqual(["T1595", "T1190"]);
    expect(c.impact).not.toBe(cachedFor(chainA().chain).impact);
    expect(c.impact).not.toMatch(/\d/); // no hardcoded counts (D1)
  });

  it("a pivoted A chain (R1>R2>R3>R1) keeps the A answer, in A and in mixed", () => {
    for (const base of [chainA().chain, asMixed(chainA().chain)]) {
      const pivot: AttackChain = { ...base, steps: [...base.steps, { ...base.steps[0], index: 4 }] };
      expect(chainKey(pivot)).toBe("R1>R2>R3>R1");
      expect(cachedFor(pivot).riskScore).toBe(92);
    }
  });

  it("unknown sequences fall back to the scenario entry, then the formula", () => {
    const partialA: AttackChain = { ...chainA().chain, steps: chainA().chain.steps.slice(0, 2) };
    expect(cachedFor(partialA).riskScore).toBe(92); // scenario entry
    const partialMixed = asMixed(partialA);
    expect(cachedFor(partialMixed).riskScore).toBe(80); // formula: 60 + 10 * 2
  });

  it("RULE_MITRE covers R6-R8", () => {
    expect(RULE_MITRE.R6_PATH_SCAN.map((m) => m.id)).toEqual(["T1595"]);
    expect(RULE_MITRE.R7_INJECTION).toEqual([{ id: "T1190", name: "Exploit Public-Facing Application", tactic: "Initial Access" }]);
    expect(RULE_MITRE.R8_BRUTE_FORCE).toEqual([{ id: "T1110.001", name: "Password Guessing", tactic: "Credential Access" }]);
  });
});

describe("assessCached", () => {
  it("never calls the live caller", async () => {
    let called = false;
    setLiveCaller(async () => { called = true; return { impact: "x", mitre: [], riskScore: 1 }; });
    const a = await assessCached(chainScan(), []);
    expect(called).toBe(false);
    expect(a.source).toBe("cache");
    expect(a.chainId).toBe("chain-scan");
    expect(a.model).toBeUndefined();
  });
});
