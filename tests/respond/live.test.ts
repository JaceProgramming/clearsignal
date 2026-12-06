import { describe, expect, it } from "vitest";
import { buildPrompt, buildRequest, parseAssessment, responseText } from "@/ai/live";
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

describe("Gemini request and response (no network)", () => {
  it("request asks for JSON with the schema and carries only the chain", () => {
    const { chain, events } = chainA();
    const body = buildRequest(chain, flaggedEvents(chain, events));
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema.required).toEqual(["impact", "mitre", "riskScore"]);
    expect(JSON.parse(body.contents[0].parts[0].text).events).toHaveLength(16);
  });

  it("reads the answer text, skips thought parts, rejects unfinished answers", () => {
    const ok = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "thinking", thought: true }, { text: "{\"a\":1}" }] } }] };
    expect(responseText(ok)).toBe("{\"a\":1}");
    expect(() => responseText({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{" }] } }] })).toThrow();
    expect(() => responseText({})).toThrow();
  });
});

describe("Round 3 system prompt", () => {
  it("carries the scoring rubric and asks for plain words", () => {
    const { chain, events } = chainA();
    const sys = buildRequest(chain, flaggedEvents(chain, events)).systemInstruction.parts[0].text;
    expect(sys).toMatch(/90 or higher/);
    expect(sys).toMatch(/80 to 89/);
    expect(sys).toMatch(/below 80/);
    expect(sys).toMatch(/plain words/i);
    expect(sys).toMatch(/data theft/i);
  });
});
