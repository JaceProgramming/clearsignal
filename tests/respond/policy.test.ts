import { describe, expect, it } from "vitest";
import { decide, POLICY } from "@/respond/policy";

describe("policy tiers (ROUND3)", () => {
  it("thresholds", () => {
    expect(POLICY).toEqual({ AUTO_BLOCK_AT: 90, APPROVE_AT: 70 });
  });
  it.each([
    [100, "auto-block"], [92, "auto-block"], [90, "auto-block"],
    [89, "needs-approval"], [88, "needs-approval"], [70, "needs-approval"],
    [69, "watch"], [0, "watch"],
  ] as const)("risk %i -> %s", (riskScore, want) => {
    expect(decide({ riskScore })).toBe(want);
  });
});
