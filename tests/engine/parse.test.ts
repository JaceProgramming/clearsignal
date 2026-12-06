import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, parseUpload } from "@/data/parse";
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
