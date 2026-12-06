// Round 3 rules R6-R8 on small hand-made inputs (docs/ROUND3.md engine section).
import { describe, expect, it } from "vitest";
import type { LogEvent } from "@/types";
import { detect, injectionKind } from "@/engine/detect";
import { explainStep, watchHits } from "@/engine/explain";

const T0 = Date.parse("2026-12-08T09:00:00.000Z");
let seq = 0;
function ev(sec: number, p: Partial<LogEvent>): LogEvent {
  seq++;
  return {
    id: `R-${String(seq).padStart(4, "0")}`,
    ts: new Date(T0 + sec * 1000).toISOString(),
    ip: "192.0.2.1",
    method: "GET",
    path: "/",
    status: 200,
    bytes: 100,
    ...p,
  };
}
const rules = (events: LogEvent[]) => detect(events, "upload").hits.map((h) => h.rule);
const SCANNER = "203.0.113.66";
const probe = (sec: number, k: number, status = 404, ip = SCANNER) => ev(sec, { ip, path: `/probe-${k}.php`, status, bytes: 162 });
const fail = (sec: number, ip: string, user: string) => ev(sec, { ip, user, method: "POST", path: "/login", status: 401 });

describe("R6 site scan", () => {
  it("fires on 15 misses on 15 distinct paths in 60 s (inclusive edge), entity ip", () => {
    const evs = Array.from({ length: 15 }, (_, k) => probe(k === 14 ? 60 : k * 4, k, k % 3 === 0 ? 403 : 404));
    const r = detect(evs, "upload");
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0].rule).toBe("R6_PATH_SCAN");
    expect(r.hits[0].entity).toEqual({ kind: "ip", value: SCANNER });
    expect(r.hits[0].eventIds).toHaveLength(15);
    expect(r.hits[0].summary).toBe(`${SCANNER} probed 15 paths and got 15 not-found or forbidden answers in 60 s`);
  });
  it("silent at 14 misses", () => {
    expect(rules(Array.from({ length: 14 }, (_, k) => probe(k, k)))).toEqual([]);
  });
  it("silent with only 14 distinct paths (crawler decoy shape)", () => {
    expect(rules(Array.from({ length: 30 }, (_, k) => probe(k, k % 14)))).toEqual([]);
  });
  it("silent when spread past 60 s", () => {
    expect(rules(Array.from({ length: 15 }, (_, k) => probe(k * 5, k)))).toEqual([]);
  });
  it("ignores 200s and other statuses", () => {
    expect(rules(Array.from({ length: 20 }, (_, k) => probe(k, k, k % 2 ? 200 : 500)))).toEqual([]);
  });
  it("does not mix IPs", () => {
    const evs = Array.from({ length: 16 }, (_, k) => probe(k, k, 404, k % 2 ? SCANNER : "203.0.113.67"));
    expect(rules(evs)).toEqual([]);
  });
});

describe("R7 injection", () => {
  it.each([
    ["/products?id=1%20UNION%20SELECT%20name,pass%20FROM%20users", "SQL injection"],
    ["/products?id=1+union+all+select+1", "SQL injection"],
    ["/search?q=%27%20or%201%3D1--", "SQL injection"],
    ["/search?q=x' OR 1=1", "SQL injection"],
    ["/item?id=1%20AND%20SLEEP(5)", "SQL injection"],
    ["/download?file=../../../etc/passwd", "path traversal"],
    ["/download?file=..%2F..%2Fboot.ini", "path traversal"],
    ["/static/%2Fetc%2Fpasswd", "path traversal"],
    ["/comment?text=%3CScript%3Ealert(1)%3C/script%3E", "script injection"],
  ])("matches %s", (path, kind) => {
    expect(injectionKind(path)).toBe(kind);
  });
  it.each(["/api/items/1234", "/api/users?role=admin", "/export/customers.csv", "/search?q=union", "/search?q=50%", "/docs/select-a-union.html", "/search?q=..."])(
    "does not match %s",
    (path) => {
      expect(injectionKind(path)).toBeUndefined();
    },
  );
  it("decodes only once: double-encoded traversal stays hidden", () => {
    expect(injectionKind("/download?file=..%252F..%252Fetc")).toBeUndefined();
  });

  const inj = (sec: number, ip = SCANNER) => ev(sec, { ip, path: "/search?q=%27%20or%201%3D1--", status: 500 });
  it("fires on 3 injection requests from one IP within 5 min (inclusive edge)", () => {
    const r = detect([inj(0), inj(100), inj(300), ev(50, { ip: SCANNER, path: "/" })], "upload");
    expect(r.hits.map((h) => h.rule)).toEqual(["R7_INJECTION"]);
    expect(r.hits[0].entity).toEqual({ kind: "ip", value: SCANNER });
    expect(r.hits[0].eventIds).toHaveLength(3);
    expect(r.hits[0].summary).toBe(`3 injection attempts (SQL injection) from ${SCANNER} in 5 min`);
  });
  it("silent at 2 requests, past 5 min, or across IPs", () => {
    expect(rules([inj(0), inj(10)])).toEqual([]);
    expect(rules([inj(0), inj(150), inj(301)])).toEqual([]);
    expect(rules([inj(0), inj(1), inj(2, "203.0.113.67")])).toEqual([]);
  });
});

describe("R8 brute force on one account", () => {
  const IP = "198.51.100.77";
  it("fires on 8 failures on one user from one IP within 5 min (inclusive edge), entity user", () => {
    const evs = Array.from({ length: 8 }, (_, k) => fail(k === 7 ? 300 : k * 30, IP, "o.adeyemi"));
    const r = detect(evs, "upload");
    expect(r.hits.map((h) => h.rule)).toEqual(["R8_BRUTE_FORCE"]);
    expect(r.hits[0].entity).toEqual({ kind: "user", value: "o.adeyemi" });
    expect(r.hits[0].summary).toBe(`8 failed logins on o.adeyemi from ${IP} in 5 min`);
    expect(r.chains).toEqual([]);
  });
  it("silent at 7 failures (forgotten-password decoy is 4)", () => {
    expect(rules(Array.from({ length: 7 }, (_, k) => fail(k * 10, IP, "o.adeyemi")))).toEqual([]);
  });
  it("silent when spread past 5 min, across users or across IPs", () => {
    expect(rules(Array.from({ length: 8 }, (_, k) => fail(k * 43, IP, "o.adeyemi")))).toEqual([]);
    expect(rules(Array.from({ length: 8 }, (_, k) => fail(k, IP, k % 2 ? "o.adeyemi" : "f.dubois")))).toEqual([]);
    expect(rules(Array.from({ length: 8 }, (_, k) => fail(k, k % 2 ? IP : "198.51.100.78", "o.adeyemi")))).toEqual([]);
  });
  it("credential stuffing across many users does not also fire R8", () => {
    const users = ["u1", "u2", "u3", "u4", "u5"];
    expect(rules(Array.from({ length: 20 }, (_, k) => fail(k, IP, users[k % 5])))).toEqual(["R1_CRED_STUFFING"]);
  });
});

describe("R6 -> R7 chain, explain rows, watchHits", () => {
  const scan = Array.from({ length: 20 }, (_, k) => probe(k * 2, k));
  const injections = ["/search?q=%27%20or%201%3D1--", "/download?file=../../etc/passwd", "/c?t=%3Cscript%3E"].map((path, k) =>
    ev(120 + k * 30, { ip: SCANNER, path, status: 400 }),
  );
  const brute = Array.from({ length: 9 }, (_, k) => fail(3000 + k * 20, "198.51.100.77", "o.adeyemi"));
  const all = [...scan, ...injections, ...brute];
  const r = detect(all, "upload");

  it("correlates scan and injection on the shared IP; R8 stays alone", () => {
    expect(r.hits.map((h) => h.rule)).toEqual(["R6_PATH_SCAN", "R7_INJECTION", "R8_BRUTE_FORCE"]);
    expect(r.chains).toHaveLength(1);
    expect(r.chains[0].steps.map((s) => [s.rule, s.title])).toEqual([
      ["R6_PATH_SCAN", "Site scan"],
      ["R7_INJECTION", "Injection attempts"],
    ]);
    expect(r.chains[0].entities).toEqual({ ips: [SCANNER], users: [], apiKeys: [] });
    expect(r.hits[1].summary).toBe(`3 injection attempts (SQL injection, path traversal, script injection) from ${SCANNER} in 60 s`);
  });

  it("watchHits returns only the hit outside every chain", () => {
    expect(watchHits(r.hits, r.chains).map((h) => h.rule)).toEqual(["R8_BRUTE_FORCE"]);
    expect(watchHits(r.hits, [])).toEqual(r.hits);
    expect(watchHits([], r.chains)).toEqual([]);
  });

  it("explainStep rows for R6 and R7 meet their thresholds", () => {
    const [s6, s7] = r.chains[0].steps;
    expect(explainStep(s6, all)).toEqual([
      { label: "Not-found or forbidden answers", observed: 20, threshold: 15, unit: "answers", op: ">=", met: true },
      { label: "Distinct paths probed", observed: 20, threshold: 15, unit: "paths", op: ">=", met: true },
      { label: "Time window", observed: 38, threshold: 60, unit: "s", op: "<=", met: true },
    ]);
    expect(explainStep(s7, all)).toEqual([
      { label: "Requests carrying injection", observed: 3, threshold: 3, unit: "requests", op: ">=", met: true },
      { label: "Time window", observed: 1, threshold: 5, unit: "min", op: "<=", met: true },
    ]);
  });

  it("explainStep rows for R8", () => {
    const h = r.hits[2];
    const step = { index: 1, rule: h.rule, title: "x", summary: h.summary, ts: h.firstTs, eventIds: h.eventIds };
    expect(explainStep(step, all)).toEqual([
      { label: "Failed logins on one account", observed: 9, threshold: 8, unit: "logins", op: ">=", met: true },
      { label: "Time window", observed: 2.7, threshold: 5, unit: "min", op: "<=", met: true },
    ]);
  });
});
