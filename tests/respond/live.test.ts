import { describe, expect, it } from "vitest";
import { buildPrompt, parseAssessment } from "@/ai/live";
import { flaggedEvents } from "@/ai/assess";
import { chainA } from "./fixtures";

describe("live Stage 2 helpers (no network)", () => {
  it("prompt carries only chain steps and flagged events, never background logs", () => {
    const { chain, events } = chainA();
    const prompt = JSON.parse(buildPrompt(chain, flaggedEvents(chain, events)));
    expect(prompt.events).toHaveLength(16);
    expect(prompt.steps).toHaveLength(3);
    expect(JSON.stringify(prompt)).not.toContain("N-000000");
  });

  it("parses a valid structured output and clamps the score", () => {
    const a = parseAssessment(JSON.stringify({ impact: " Bad. ", mitre: [{ id: "T1078", name: "Valid Accounts", tactic: "Initial Access" }], riskScore: 140.4 }));
    expect(a).toEqual({ impact: "Bad.", mitre: [{ id: "T1078", name: "Valid Accounts", tactic: "Initial Access" }], riskScore: 100 });
  });

  it("rejects malformed output so assess falls back to cache", () => {
    expect(() => parseAssessment("not json")).toThrow();
    expect(() => parseAssessment(JSON.stringify({ impact: "", mitre: [], riskScore: 5 }))).toThrow();
    expect(() => parseAssessment(JSON.stringify({ impact: "x", mitre: [{ id: 1 }], riskScore: 5 }))).toThrow();
    expect(() => parseAssessment(JSON.stringify({ impact: "x", mitre: [], riskScore: "high" }))).toThrow();
  });
});
