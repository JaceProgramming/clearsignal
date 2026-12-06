// /api/analyze handler: wiring, validation, and "AI not called with 0 chains".
import { describe, expect, it, vi } from "vitest";
import type { AnalyzeResponse } from "@/types";
import { loadScenario } from "@/data/scenarios";

const assessSpy = vi.hoisted(() => vi.fn());
vi.mock("@/ai/assess", async (orig) => {
  const mod = await orig<typeof import("@/ai/assess")>();
  assessSpy.mockImplementation(mod.assess);
  return { assess: assessSpy };
});

const { POST } = await import("@/app/api/analyze/route");

const call = (body: unknown) =>
  POST(new Request("http://x/api/analyze", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("POST /api/analyze", () => {
  it("scenario A: one chain, one assessment, LLM sees only the 16 flagged events", async () => {
    assessSpy.mockClear();
    const res = await call({ scenario: "cred-stuffing", events: loadScenario("cred-stuffing") });
    expect(res.status).toBe(200);
    const body = (await res.json()) as AnalyzeResponse;
    expect(body.stats).toMatchObject({ raw: 1240, flagged: 16, chains: 1 });
    expect(body.assessments).toHaveLength(1);
    expect(body.assessments[0].chainId).toBe(body.chains[0].id);
    expect(assessSpy).toHaveBeenCalledTimes(1);
    expect(assessSpy.mock.calls[0][1]).toHaveLength(16);
    expect(body.economics).toBeDefined();
  });

  it("normal: AI not called", async () => {
    assessSpy.mockClear();
    const body = (await (await call({ scenario: "normal", events: loadScenario("normal") })).json()) as AnalyzeResponse;
    expect(body.stats.chains).toBe(0);
    expect(body.assessments).toEqual([]);
    expect(assessSpy).not.toHaveBeenCalled();
  });

  it("rejects bad input with 400", async () => {
    expect((await call("not json")).status).toBe(400);
    expect((await call({ scenario: "nope", events: [] })).status).toBe(400);
    expect((await call({ scenario: "upload", events: [{ id: 1 }] })).status).toBe(400);
  });
});
