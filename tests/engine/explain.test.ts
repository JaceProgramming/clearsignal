// H4: observed vs threshold per step, against DETECTION §4.
import { describe, expect, it } from "vitest";
import { loadScenario } from "@/data/scenarios";
import { detect } from "@/engine/detect";
import { explainStep, RULE_CONDITION } from "@/engine/explain";

const view = (id: "cred-stuffing" | "api-key-abuse") => {
  const events = loadScenario(id);
  const [chain] = detect(events, id).chains;
  return chain.steps.map((s) => ({ rule: s.rule, rows: explainStep(s, events) }));
};
const pick = (rows: ReturnType<typeof explainStep>) => rows.map((r) => [r.observed, r.threshold, r.op, r.met]);

describe("explainStep", () => {
  it("scenario A: R1 12 / 8 users / 50 s, R2 2 min, R3 3 requests / 60 MB", () => {
    const [r1, r2, r3] = view("cred-stuffing");
    expect(pick(r1.rows)).toEqual([[12, 10, ">=", true], [8, 5, ">=", true], [50, 60, "<=", true]]);
    expect(pick(r2.rows)).toEqual([[2, 15, "<=", true]]);
    expect(pick(r3.rows)).toEqual([[3, 20, ">=", false], [60, 50, ">=", true]]);
  });

  it("scenario B: R4 3 IPs / 8 min, R5 2 calls, R3 6 requests / 72 MB", () => {
    const [r4, r5, r3] = view("api-key-abuse");
    expect(pick(r4.rows)).toEqual([[3, 3, ">=", true], [8, 10, "<=", true]]);
    expect(pick(r5.rows)).toEqual([[2, 1, ">=", true]]);
    expect(pick(r3.rows)).toEqual([[6, 20, ">=", false], [72, 50, ">=", true]]);
  });

  it("every row has a label and unit; every rule has a condition sentence", () => {
    for (const s of [...view("cred-stuffing"), ...view("api-key-abuse")]) {
      for (const r of s.rows) {
        expect(r.label).not.toBe("");
        expect(r.unit).not.toBe("");
      }
      expect(RULE_CONDITION[s.rule]).toMatch(/\.$/);
    }
    expect(RULE_CONDITION.R1_CRED_STUFFING).toContain("10 failed logins");
    expect(RULE_CONDITION.R3_BULK_EXPORT).toContain("50 MB");
  });

  it("is pure: same input, same output, input untouched", () => {
    const events = loadScenario("cred-stuffing");
    const copy = structuredClone(events);
    const [chain] = detect(events, "cred-stuffing").chains;
    expect(explainStep(chain.steps[0], events)).toEqual(explainStep(chain.steps[0], events));
    expect(events).toEqual(copy);
  });
});
