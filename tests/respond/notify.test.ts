import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FROM, maskAddress, notifyAdmin, resendSender, setMailSender, type MailMessage } from "@/ai/notify";
import { buildAlertEmail } from "@/respond/alertEmail";
import { cachedFor } from "@/ai/cache";
import type { AttackChain } from "@/types";
import { asMixed, bruteHit, chainA, chainB, chainScan } from "./fixtures";

const ADDRESS = "admin@example.test";
const KEY = "re_test_not_a_real_key";

function input(over: Partial<{ unlocked: boolean; autoProtect: boolean; chains: AttackChain[] }> = {}) {
  const chains = over.chains ?? [asMixed(chainA().chain, "c-a"), asMixed(chainB(), "c-b"), chainScan()];
  return {
    chains,
    assessments: chains.map((c) => ({ chainId: c.id, ...cachedFor(c), source: "cache" as const, stage2Ms: 1 })),
    stats: chainA().stats,
    hits: [bruteHit()],
    unlocked: over.unlocked ?? true,
    autoProtect: over.autoProtect ?? true,
  };
}

let sent: { msg: MailMessage; apiKey: string }[];
beforeEach(() => {
  sent = [];
  setMailSender(async (msg, apiKey) => { sent.push({ msg, apiKey }); });
  vi.stubEnv("RESEND_API_KEY", KEY);
  vi.stubEnv("ALERT_EMAIL_TO", ADDRESS);
  vi.stubEnv("ALERT_EMAIL_FROM", "");
});
afterEach(() => {
  setMailSender(null);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const leaks = (o: unknown) => {
  const s = JSON.stringify(o);
  return s.includes(ADDRESS) || s.includes("admin@") || s.includes(KEY);
};

describe("notifyAdmin: skip reasons", () => {
  it("locked: skipped, no send", async () => {
    const r = await notifyAdmin(input({ unlocked: false }));
    expect(r.status).toBe("skipped");
    expect(r.reason).toMatch(/owner password/i);
    expect(sent).toHaveLength(0);
  });

  it("auto-protect off: skipped", async () => {
    const r = await notifyAdmin(input({ autoProtect: false }));
    expect(r).toMatchObject({ status: "skipped" });
    expect(r.reason).toMatch(/auto-protect/i);
    expect(sent).toHaveLength(0);
  });

  it("nothing blocked: skipped", async () => {
    const r = await notifyAdmin(input({ chains: [asMixed(chainB())] }));
    expect(r.status).toBe("skipped");
    expect(r.reason).toMatch(/nothing was blocked/i);
    const none = await notifyAdmin(input({ chains: [] }));
    expect(none.status).toBe("skipped");
    expect(sent).toHaveLength(0);
  });

  it.each(["RESEND_API_KEY", "ALERT_EMAIL_TO"])("missing %s: skipped, not set up", async (name) => {
    vi.stubEnv(name, "");
    const r = await notifyAdmin(input());
    expect(r.status).toBe("skipped");
    expect(r.reason).toMatch(/not set up/i);
    expect(sent).toHaveLength(0);
  });

  it("an address without @: skipped, not set up", async () => {
    vi.stubEnv("ALERT_EMAIL_TO", "nobody");
    expect((await notifyAdmin(input())).reason).toMatch(/not set up/i);
  });
});

describe("notifyAdmin: send", () => {
  it("sends one email with the built content; result is masked", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T13:00:00Z"));
    const i = input();
    const r = await notifyAdmin(i);
    expect(r).toEqual({ status: "sent", to: "a***@example.test" });
    expect(sent).toHaveLength(1);
    const { msg, apiKey } = sent[0];
    const email = buildAlertEmail(i)!;
    expect(apiKey).toBe(KEY);
    expect(msg).toMatchObject({ from: DEFAULT_FROM, to: ADDRESS, subject: email.subject, html: email.html, text: email.text });
    expect(DEFAULT_FROM).toBe("Signal in the Noise <onboarding@resend.dev>");
    expect(msg.idempotencyKey.startsWith(email.signature)).toBe(true);
    expect(leaks(r)).toBe(false);
  });

  it("same incident in the same 5 minutes -> same idempotency key; later bucket -> new key", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T13:00:10Z"));
    await notifyAdmin(input());
    vi.setSystemTime(new Date("2026-12-06T13:04:50Z"));
    await notifyAdmin(input());
    vi.setSystemTime(new Date("2026-12-06T13:05:10Z"));
    await notifyAdmin(input());
    const keys = sent.map((s) => s.msg.idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it("ALERT_EMAIL_FROM overrides the sender", async () => {
    vi.stubEnv("ALERT_EMAIL_FROM", "Alerts <alerts@example.test>");
    await notifyAdmin(input());
    expect(sent[0].msg.from).toBe("Alerts <alerts@example.test>");
  });

  it("a failing sender does not throw; the reason leaks neither the address nor the key", async () => {
    setMailSender(async () => { throw new Error(`refused ${ADDRESS} with ${KEY}`); });
    const r = await notifyAdmin(input());
    expect(r.status).toBe("failed");
    expect(r.reason).toBeTruthy();
    expect(r.to).toBe("a***@example.test");
    expect(leaks(r)).toBe(false);
  });

  it("a hanging sender resolves as failed after the timeout", async () => {
    vi.useFakeTimers();
    setMailSender(() => new Promise(() => {}));
    const p = notifyAdmin(input());
    await vi.advanceTimersByTimeAsync(5000);
    const r = await p;
    expect(r.status).toBe("failed");
    expect(r.reason).toMatch(/time/i);
  });
});

describe("resendSender (fetch stubbed, no network)", () => {
  const msg: MailMessage = { from: DEFAULT_FROM, to: ADDRESS, subject: "s", html: "<p>h</p>", text: "t", idempotencyKey: "abc-1" };

  it("POSTs JSON to the Resend endpoint with bearer auth and the idempotency key", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "x" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await resendSender(msg, KEY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    const h = new Headers(init.headers);
    expect(h.get("authorization")).toBe(`Bearer ${KEY}`);
    expect(h.get("idempotency-key")).toBe("abc-1");
    expect(h.get("content-type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ from: DEFAULT_FROM, to: ADDRESS, subject: "s", html: "<p>h</p>", text: "t" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("throws on a non-2xx answer (notifyAdmin turns it into failed)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 422 })));
    await expect(resendSender(msg, KEY)).rejects.toThrow(/422/);
    setMailSender(null);
    const r = await notifyAdmin(input());
    expect(r.status).toBe("failed");
    expect(r.reason).toMatch(/422/);
    expect(leaks(r)).toBe(false);
  });

  it("network error -> failed, never throws", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    setMailSender(null);
    const r = await notifyAdmin(input());
    expect(r.status).toBe("failed");
  });
});

describe("maskAddress", () => {
  it.each([
    ["admin@example.test", "a***@example.test"],
    ["j@example.test", "j***@example.test"],
    ["nope", "***"],
  ])("%s -> %s", (a, m) => expect(maskAddress(a)).toBe(m));
});

describe("notifyAdmin: test alert (owner button)", () => {
  afterEach(() => { setMailSender(null); vi.unstubAllEnvs(); });

  it("sends about the top chain even when nothing was auto-blocked, with a unique key each time", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("ALERT_EMAIL_TO", "admin@example.test");
    const sent: MailMessage[] = [];
    setMailSender(async (m) => { sent.push(m); });
    const i = { ...input({ chains: [asMixed(chainB())], autoProtect: false }), test: true };
    expect((await notifyAdmin(i)).status).toBe("sent");
    await new Promise((r) => setTimeout(r, 2));
    expect((await notifyAdmin(i)).status).toBe("sent");
    expect(sent[0].subject).toMatch(/Test alert: Attack found/);
    expect(sent[0].text).toMatch(/Nothing was blocked yet/);
    expect(sent[0].idempotencyKey).not.toBe(sent[1].idempotencyKey);
  });

  it("still needs the owner password", async () => {
    const r = await notifyAdmin({ ...input({ unlocked: false }), test: true });
    expect(r.status).toBe("skipped");
  });
});
