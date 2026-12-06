// One block per rule plus each decoy from DETECTION §4 (scenario C), on small hand-made inputs.
import { describe, expect, it } from "vitest";
import type { LogEvent } from "@/types";
import { detect } from "@/engine/detect";

const T0 = Date.parse("2026-12-08T09:00:00.000Z");
let seq = 0;
function ev(sec: number, p: Partial<LogEvent>): LogEvent {
  seq++;
  return {
    id: `T-${String(seq).padStart(4, "0")}`,
    ts: new Date(T0 + sec * 1000).toISOString(),
    ip: "192.0.2.1",
    method: "GET",
    path: "/",
    status: 200,
    bytes: 100,
    ...p,
  };
}
const fail = (sec: number, ip: string, user: string) => ev(sec, { ip, user, method: "POST", path: "/login", status: 401 });
const ok = (sec: number, ip: string, user: string) => ev(sec, { ip, user, method: "POST", path: "/login", status: 200 });
const rules = (events: LogEvent[]) => detect(events, "upload").hits.map((h) => h.rule);

describe("R1 credential stuffing", () => {
  const users = ["u1", "u2", "u3", "u4", "u5"];
  it("fires on 10 failures across 5 users in 60 s (inclusive edge)", () => {
    const evs = Array.from({ length: 10 }, (_, k) => fail(k === 9 ? 60 : k * 5, "203.0.113.9", users[k % 5]));
    const r = detect(evs, "upload");
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0].eventIds).toHaveLength(10);
    expect(r.hits[0].entity).toEqual({ kind: "ip", value: "203.0.113.9" });
  });
  it("silent at 9 failures", () => {
    expect(rules(Array.from({ length: 9 }, (_, k) => fail(k, "203.0.113.9", users[k % 5])))).toEqual([]);
  });
  it("silent with only 4 users", () => {
    expect(rules(Array.from({ length: 12 }, (_, k) => fail(k, "203.0.113.9", users[k % 4])))).toEqual([]);
  });
  it("silent when spread past 60 s", () => {
    expect(rules(Array.from({ length: 10 }, (_, k) => fail(k * 7, "203.0.113.9", users[k % 5])))).toEqual([]);
  });
  it("a burst that keeps extending stays one hit", () => {
    const evs = Array.from({ length: 30 }, (_, k) => fail(k * 5, "203.0.113.9", users[k % 5]));
    const r = detect(evs, "upload");
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0].eventIds).toHaveLength(30);
  });
});

describe("R2 suspicious login", () => {
  const stuffing = (ip: string) => Array.from({ length: 10 }, (_, k) => fail(k, ip, `v${k % 5}`));
  it("fires on success from the R1 IP within 15 min", () => {
    const r = detect([...stuffing("203.0.113.9"), ok(9 + 15 * 60, "203.0.113.9", "m.x")], "upload");
    expect(r.hits.map((h) => h.rule)).toEqual(["R1_CRED_STUFFING", "R2_SUSPICIOUS_LOGIN"]);
    expect(r.chains).toHaveLength(1);
  });
  it("silent after 15 min", () => {
    expect(rules([...stuffing("203.0.113.9"), ok(10 + 15 * 60, "203.0.113.9", "m.x")])).toEqual(["R1_CRED_STUFFING"]);
  });
  it("silent from another IP", () => {
    expect(rules([...stuffing("203.0.113.9"), ok(30, "192.0.2.5", "m.x")])).toEqual(["R1_CRED_STUFFING"]);
  });
});

describe("R3 bulk export", () => {
  const exp = (sec: number, bytes: number, p: Partial<LogEvent> = { user: "e.x" }) => ev(sec, { path: "/export/x.csv", bytes, ...p });
  it("fires on >= 50 MB in 5 min", () => {
    expect(rules([exp(0, 25_000_000), exp(300, 25_000_000)])).toEqual(["R3_BULK_EXPORT"]);
  });
  it("fires on 20 requests", () => {
    expect(rules(Array.from({ length: 20 }, (_, k) => exp(k * 10, 1000)))).toEqual(["R3_BULK_EXPORT"]);
  });
  it("silent on 19 small requests or 49.9 MB", () => {
    expect(rules(Array.from({ length: 19 }, (_, k) => exp(k * 10, 1000)))).toEqual([]);
    expect(rules([exp(0, 49_999_999)])).toEqual([]);
  });
  it("falls back to sessionId, then apiKey", () => {
    const s = detect([exp(0, 60_000_000, { sessionId: "s1" })], "upload");
    expect(s.hits[0].entity).toEqual({ kind: "session", value: "s1" });
    const k = detect([exp(0, 60_000_000, { apiKey: "k1" })], "upload");
    expect(k.hits[0].entity).toEqual({ kind: "apiKey", value: "k1" });
  });
  it("ignores non-2xx and non-GET", () => {
    expect(rules([exp(0, 60_000_000, { user: "e.x", status: 403 }), exp(1, 60_000_000, { user: "e.x", method: "POST" })])).toEqual([]);
  });
});

describe("R4 key abuse", () => {
  const key = (sec: number, ip: string) => ev(sec, { apiKey: "k1", ip });
  it("fires on 3 IPs within 10 min and takes every key event in the window", () => {
    const r = detect([key(0, "198.51.100.1"), key(60, "198.51.100.1"), key(120, "198.51.100.2"), key(600, "198.51.100.3")], "upload");
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0].eventIds).toHaveLength(4);
  });
  it("silent on 2 IPs or 3 IPs spread past 10 min", () => {
    expect(rules([key(0, "10.0.0.1"), key(60, "192.0.2.88")])).toEqual([]);
    expect(rules([key(0, "198.51.100.1"), key(400, "198.51.100.2"), key(800, "198.51.100.3")])).toEqual([]);
  });
});

describe("R5 privilege escalation", () => {
  it("fires for non-admin 2xx on /admin", () => {
    expect(rules([ev(0, { user: "e.x", role: "user", method: "PUT", path: "/admin/users/1/role" })])).toEqual(["R5_PRIVESC"]);
    expect(rules([ev(0, { apiKey: "k1", role: "service", method: "POST", path: "/admin/users" })])).toEqual(["R5_PRIVESC"]);
  });
  it("silent when the role is unknown (e.g. access logs)", () => {
    expect(rules([ev(0, { user: "e.x", method: "PUT", path: "/admin/users/1/role" })])).toEqual([]);
  });
  it("silent for admins and for denied calls", () => {
    expect(rules([ev(0, { user: "root.x", role: "admin", method: "PUT", path: "/admin/users/1/role" })])).toEqual([]);
    expect(rules([ev(0, { user: "e.x", role: "user", path: "/admin", status: 403 })])).toEqual([]);
  });
});

describe("correlation", () => {
  it("a single hit is a watch, not a chain", () => {
    const r = detect([ev(0, { user: "e.x", role: "user", path: "/admin/x" })], "upload");
    expect(r.stats).toMatchObject({ flagged: 1, chains: 0 });
  });
  it("links hits sharing an entity within 30 min, not beyond", () => {
    const a = ev(0, { user: "e.x", role: "user", path: "/admin/x" });
    const near = ev(30 * 60, { user: "e.x", path: "/export/a", bytes: 60_000_000 });
    expect(detect([a, near], "upload").chains).toHaveLength(1);
    const far = ev(31 * 60, { user: "e.x", path: "/export/a", bytes: 60_000_000 });
    expect(detect([a, far], "upload").chains).toHaveLength(0);
  });
  it("caps steps at 6", () => {
    const evs = Array.from({ length: 8 }, (_, k) => ev(k * 11 * 60, { user: "e.x", role: "user", path: "/admin/x" }));
    const r = detect(evs, "upload");
    expect(r.hits).toHaveLength(8);
    expect(r.chains[0].steps).toHaveLength(6);
  });
});

describe("decoys stay silent (DETECTION §4 C)", () => {
  it("office NAT: 3 typo failures by 3 users", () => {
    expect(rules([fail(0, "192.0.2.50", "a"), fail(20, "192.0.2.50", "b"), fail(45, "192.0.2.50", "c")])).toEqual([]);
  });
  it("forgotten password: 4 failures then success", () => {
    const evs = [0, 60, 120, 180].map((s) => fail(s, "192.0.2.77", "j.p"));
    expect(rules([...evs, ok(300, "192.0.2.77", "j.p")])).toEqual([]);
  });
  it("travelling user from a never-seen IP", () => {
    expect(rules([ok(0, "192.0.2.230", "a.s")])).toEqual([]);
  });
  it("real admin role change", () => {
    expect(rules([ev(0, { user: "ops", role: "admin", method: "PUT", path: "/admin/users/u-2001/role" })])).toEqual([]);
  });
  it("big legit export of 45 MB and routine exports", () => {
    expect(rules([
      ev(0, { user: "f.l", path: "/export/ledger.csv", bytes: 45_000_000 }),
      ev(10, { user: "r.o", path: "/export/a.csv", bytes: 850_000 }),
      ev(20, { user: "t.n", path: "/export/b.csv", bytes: 120_000 }),
    ])).toEqual([]);
  });
  it("CI key on two IPs", () => {
    expect(rules([ev(0, { apiKey: "k", ip: "10.0.4.12" }), ev(120, { apiKey: "k", ip: "192.0.2.88" })])).toEqual([]);
  });
  it("nightly cron burst and crawler 404s", () => {
    const cron = Array.from({ length: 60 }, (_, k) => ev(k, { user: "svc", role: "service", path: "/api/sync" }));
    const crawl = Array.from({ length: 30 }, (_, k) => ev(k * 3, { ip: "192.0.2.240", path: "/wp-login.php", status: 404 }));
    expect(rules([...cron, ...crawl])).toEqual([]);
  });
});
