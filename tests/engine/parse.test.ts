import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, parseUpload, toAccessLog } from "@/data/parse";
import { loadScenario } from "@/data/scenarios";
import { detect } from "@/engine/detect";

const HEADER = "ts,ip,user,method,path,status,bytes,ua";

describe("parseUpload", () => {
  it("round-trips a bundled scenario as JSON and detects the same chain", () => {
    const events = loadScenario("cred-stuffing");
    const parsed = parseUpload(JSON.stringify(events), "logs.json");
    expect(parsed).toEqual(events);
    expect(detect(parsed, "upload").stats).toMatchObject({ flagged: 16, chains: 1 });
  });

  it("parses CSV with quoted fields and optional columns", () => {
    const csv = [
      `${HEADER},apiKey,role,sessionId`,
      `2026-12-08T09:00:00Z,192.0.2.1,a.b,get,/x,200,10,"Mozilla/5.0 (X11, Linux) ""q""",,user,s1`,
      `2026-12-08T09:00:01Z,198.51.100.2,,POST,/admin/users,200,5,curl/8,key_1,service,`,
    ].join("\r\n");
    const [a, b] = parseUpload(csv, "logs.csv");
    expect(a).toEqual({ id: "U-000001", ts: "2026-12-08T09:00:00.000Z", ip: "192.0.2.1", user: "a.b", method: "GET", path: "/x", status: 200, bytes: 10, ua: 'Mozilla/5.0 (X11, Linux) "q"', role: "user", sessionId: "s1" });
    expect(b).toMatchObject({ id: "U-000002", apiKey: "key_1", role: "service" });
    expect(b.user).toBeUndefined();
  });

  it("returns valid Stage1Stats for an upload without a chain", () => {
    const csv = `${HEADER}\n2026-12-08T09:00:00Z,192.0.2.1,a.b,GET,/,200,10,x\n`;
    const r = detect(parseUpload(csv, "a.csv"), "upload");
    expect(r.stats).toMatchObject({ raw: 1, flagged: 0, dropped: 1, droppedPct: 100, chains: 0 });
  });

  it.each([
    ["", "a.csv", "empty"],
    ["{\"a\":1}", "a.json", "array"],
    ["[{", "a.json", "not valid JSON"],
    ["[]", "a.json", "no log events"],
    ["ts,ip\n1,2", "a.csv", "header is missing"],
    [`${HEADER}\nnope,192.0.2.1,a,GET,/,200,1,x`, "a.csv", "line 2: invalid or missing ts"],
    [`${HEADER}\n2026-12-08T09:00:00Z,192.0.2.1,a,FETCH,/,200,1,x`, "a.csv", "method"],
    [`${HEADER}\n2026-12-08T09:00:00Z,192.0.2.1,a,GET,/,abc,1,x`, "a.csv", "status"],
    [`${HEADER}\n2026-12-08T09:00:00Z,192.0.2.1,a,GET,/,200,1,"x`, "a.csv", "unterminated"],
    ['[{"id":"x","ts":"2026-12-08T09:00:00Z","ip":"1","method":"GET","path":"/","status":200,"bytes":1},{"id":"x","ts":"2026-12-08T09:00:00Z","ip":"1","method":"GET","path":"/","status":200,"bytes":1}]', "a.json", "Duplicate"],
  ])("rejects bad input with a one-line message (%#)", (text, name, msg) => {
    expect(() => parseUpload(text, name)).toThrow(msg);
    try { parseUpload(text, name); } catch (e) { expect((e as Error).message).not.toContain("\n"); }
  });

  it("enforces the 2 MB cap", () => {
    expect(() => parseUpload("x".repeat(MAX_UPLOAD_BYTES + 1), "big.csv")).toThrow("2 MB");
  });
});

describe("access logs (H6)", () => {
  const COMBINED = '203.0.113.7 - m.chen [08/Dec/2026:17:30:05 +0800] "GET /export/a.csv?x=1 HTTP/1.1" 200 2048 "-" "curl/8 \\"x\\""';
  const COMMON = '192.0.2.1 - - [08/Dec/2026:09:30:06 +0000] "POST /login HTTP/1.0" 401 -';

  it("round-trips scenario A: same hits, flagged and chains as the JSON path", () => {
    const events = loadScenario("cred-stuffing");
    const viaJson = detect(events, "cred-stuffing");
    const text = toAccessLog(events);
    expect(text.split("\n").filter(Boolean)).toHaveLength(1240);
    const parsed = parseUpload(text, "access.log");
    expect(parsed).toHaveLength(1240);
    expect(parsed[0].id).toBe("L-000001");
    const viaLog = detect(parsed, "upload");
    expect(viaLog.hits.map((h) => h.rule)).toEqual(viaJson.hits.map((h) => h.rule));
    expect(viaLog.stats).toMatchObject({ raw: 1240, flagged: 16, chains: 1 });
    expect(viaLog.chains[0].steps.map((s) => s.rule)).toEqual(["R1_CRED_STUFFING", "R2_SUSPICIOUS_LOGIN", "R3_BULK_EXPORT"]);
  });

  it("parses combined and common lines, detected by content for any filename", () => {
    const [a, b] = parseUpload(`${COMBINED}\n${COMMON}\n`, "whatever.txt");
    expect(a).toEqual({ id: "L-000001", ts: "2026-12-08T09:30:05.000Z", ip: "203.0.113.7", user: "m.chen", method: "GET", path: "/export/a.csv?x=1", status: 200, bytes: 2048, ua: 'curl/8 "x"' });
    expect(b).toEqual({ id: "L-000002", ts: "2026-12-08T09:30:06.000Z", ip: "192.0.2.1", method: "POST", path: "/login", status: 401, bytes: 0 });
  });

  it("skips malformed lines and unknown methods in a mixed file", () => {
    const text = [COMBINED, "garbage line", '192.0.2.9 - - [08/Dec/2026:09:30:06 +0000] "OPTIONS / HTTP/1.1" 200 0', '192.0.2.9 - - [99/Foo/2026:09:30:06 +0000] "GET / HTTP/1.1" 200 0', COMMON].join("\n");
    const out = parseUpload(text, "access.log");
    expect(out.map((e) => e.id)).toEqual(["L-000001", "L-000002"]);
    expect(out.map((e) => e.ip)).toEqual(["203.0.113.7", "192.0.2.1"]);
  });

  it("throws a one-line error when no valid line remains", () => {
    const text = '192.0.2.9 - - [08/Dec/2026:09:30:06 +0000] "OPTIONS / HTTP/1.1" 200 0\nnot a log line';
    expect(() => parseUpload(text, "access.log")).toThrow("No valid access-log lines found");
  });
});

describe("access-log demo check (B and Normal)", () => {
  it("Normal survives the round trip with 0 hits", () => {
    const parsed = parseUpload(toAccessLog(loadScenario("normal")), "access.log");
    expect(parsed).toHaveLength(1050);
    const r = detect(parsed, "upload");
    expect(r.hits).toHaveLength(0);
    expect(r.stats).toMatchObject({ raw: 1050, flagged: 0, chains: 0, droppedPct: 100 });
  });

  it("B parses without crashing; with API key and role gone, no rule can see the key attack", () => {
    const parsed = parseUpload(toAccessLog(loadScenario("api-key-abuse")), "access.log");
    expect(parsed).toHaveLength(1180);
    const r = detect(parsed, "upload");
    expect(r.stats.raw).toBe(1180);
    expect(r.chains).toHaveLength(0);
  });
});
