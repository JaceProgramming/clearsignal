// /api/analyze handler: wiring, validation, "AI not called with 0 chains", and the Round 3 owner gate.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeResponse } from "@/types";
import { loadScenario } from "@/data/scenarios";
import { setMailSender, type MailSender } from "@/ai/notify";
import { setLiveCaller } from "@/ai/assess";

const spies = vi.hoisted(() => ({ assess: vi.fn(), assessCached: vi.fn(), notify: vi.fn() }));
vi.mock("@/ai/assess", async (orig) => {
  const mod = await orig<typeof import("@/ai/assess")>();
  spies.assess.mockImplementation(mod.assess);
  spies.assessCached.mockImplementation(mod.assessCached);
  return { ...mod, assess: spies.assess, assessCached: spies.assessCached };
});
vi.mock("@/ai/notify", async (orig) => {
  const mod = await orig<typeof import("@/ai/notify")>();
  spies.notify.mockImplementation(mod.notifyAdmin);
  return { ...mod, notifyAdmin: spies.notify };
});

const { POST } = await import("@/app/api/analyze/route");

const PASS = "owner-test-pass";
const call = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://x/api/analyze", {
      method: "POST",
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const json = async (res: Response) => (await res.json()) as AnalyzeResponse;

// No network in tests: every mail goes to this recorder.
const sent: unknown[] = [];
const recorder: MailSender = async (msg) => {
  sent.push(msg);
};

beforeEach(() => {
  spies.assess.mockClear();
  spies.assessCached.mockClear();
  spies.notify.mockClear();
  sent.length = 0;
  setMailSender(recorder);
  setLiveCaller(null); // never reach the network, even with a local key
  vi.stubEnv("OWNER_PASSWORD", PASS);
});
afterEach(() => {
  setMailSender(null);
  setLiveCaller(undefined);
  vi.unstubAllEnvs();
});

describe("POST /api/analyze", () => {
  it("scenario A: one chain, one assessment, Stage 2 sees only the 16 flagged events", async () => {
    const res = await call({ scenario: "cred-stuffing", events: loadScenario("cred-stuffing") });
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.stats).toMatchObject({ raw: 1240, flagged: 16, chains: 1 });
    expect(body.assessments).toHaveLength(1);
    expect(body.assessments[0].chainId).toBe(body.chains[0].id);
    expect(spies.assessCached).toHaveBeenCalledTimes(1);
    expect(spies.assessCached.mock.calls[0][1]).toHaveLength(16);
    expect(body.economics).toBeDefined();
  });

  it("normal: AI not called", async () => {
    const body = await json(await call({ scenario: "normal", events: loadScenario("normal") }, { "x-owner-pass": PASS }));
    expect(body.stats.chains).toBe(0);
    expect(body.assessments).toEqual([]);
    expect(spies.assess).not.toHaveBeenCalled();
    expect(spies.assessCached).not.toHaveBeenCalled();
  });

  it("mixed: three chains, three assessments, each sees only its own flagged events", async () => {
    const body = await json(await call({ scenario: "mixed", events: loadScenario("mixed") }));
    expect(body.stats).toMatchObject({ raw: 3500, flagged: 85, chains: 3 });
    expect(body.assessments.map((a) => a.chainId)).toEqual(body.chains.map((c) => c.id));
    expect(spies.assessCached.mock.calls.map((c) => c[1].length)).toEqual([16, 14, 46]);
  });

  it("rejects bad input with 400", async () => {
    expect((await call("not json")).status).toBe(400);
    expect((await call({ scenario: "nope", events: [] })).status).toBe(400);
    expect((await call({ scenario: "upload", events: [{ id: 1 }] })).status).toBe(400);
  });
});

describe("owner gate (Round 3)", () => {
  const mixed = () => ({ scenario: "mixed", events: loadScenario("mixed") });

  it("locked (no header): cached Stage 2, notify told unlocked=false, no mail, alert in the response", async () => {
    const body = await json(await call(mixed()));
    expect(body.unlocked).toBe(false);
    expect(spies.assess).not.toHaveBeenCalled();
    expect(spies.assessCached).toHaveBeenCalledTimes(3);
    expect(body.assessments.every((a) => a.source === "cache")).toBe(true);
    expect(spies.notify).toHaveBeenCalledTimes(1);
    expect(spies.notify.mock.calls[0][0]).toMatchObject({ unlocked: false, autoProtect: true });
    expect(body.alert?.status).toBe("skipped");
    expect(body.alert?.reason).toBeTruthy();
    expect(sent).toEqual([]);
  });

  it("wrong password: 200, unlocked=false, cached Stage 2, no mail", async () => {
    const res = await call(mixed(), { "x-owner-pass": "not-it" });
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.unlocked).toBe(false);
    expect(spies.assess).not.toHaveBeenCalled();
    expect(spies.notify.mock.calls[0][0]).toMatchObject({ unlocked: false });
    expect(body.alert?.status).toBe("skipped");
    expect(sent).toEqual([]);
  });

  it("password set nowhere: the right-looking header still does not unlock", async () => {
    vi.stubEnv("OWNER_PASSWORD", "");
    const body = await json(await call(mixed(), { "x-owner-pass": PASS }));
    expect(body.unlocked).toBe(false);
    expect(spies.assess).not.toHaveBeenCalled();
  });

  it("unlocked: live-capable assess, notify gets everything it needs, alert passed through", async () => {
    const body = await json(await call(mixed(), { "x-owner-pass": PASS }));
    expect(body.unlocked).toBe(true);
    expect(spies.assessCached).not.toHaveBeenCalled();
    expect(spies.assess).toHaveBeenCalledTimes(3);
    const input = spies.notify.mock.calls[0][0];
    expect(input).toMatchObject({ unlocked: true, autoProtect: true });
    expect(input.chains).toHaveLength(3);
    expect(input.assessments).toHaveLength(3);
    expect(input.hits).toHaveLength(9);
    expect(input.stats).toMatchObject({ raw: 3500 });
    expect(body.alert).toEqual(await spies.notify.mock.results[0].value);
  });

  it("x-auto-protect: off reaches notify", async () => {
    await call(mixed(), { "x-owner-pass": PASS, "x-auto-protect": "off" });
    expect(spies.notify.mock.calls[0][0]).toMatchObject({ unlocked: true, autoProtect: false });
  });

  it("password check without a run: events [] returns unlocked and no chains, AI not called", async () => {
    const ok = await json(await call({ scenario: "mixed", events: [] }, { "x-owner-pass": PASS }));
    expect(ok.unlocked).toBe(true);
    expect(ok.chains).toEqual([]);
    expect(ok.stats).toMatchObject({ raw: 0, chains: 0 });
    const bad = await json(await call({ scenario: "mixed", events: [] }, { "x-owner-pass": "nope" }));
    expect(bad.unlocked).toBe(false);
    expect(spies.assess).not.toHaveBeenCalled();
    expect(spies.assessCached).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("a throwing notifier still yields a 200 with alert failed", async () => {
    spies.notify.mockRejectedValueOnce(new Error("boom"));
    const res = await call(mixed(), { "x-owner-pass": PASS });
    expect(res.status).toBe(200);
    expect((await json(res)).alert).toMatchObject({ status: "failed" });
  });

  it("never echoes the password", async () => {
    const text = await (await call(mixed(), { "x-owner-pass": PASS })).text();
    expect(text).not.toContain(PASS);
  });
});
