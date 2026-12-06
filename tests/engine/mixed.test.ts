// Round 3 bundled `mixed` log: four stories that share no entity, all decoys in the background.
// Counts here are the oracle for DETECTION §4 (mixed).
import { describe, expect, it } from "vitest";
import { loadScenario } from "@/data/scenarios";
import { generateScenario } from "@/data/generate";
import { parseUpload, toAccessLog } from "@/data/parse";
import { detect } from "@/engine/detect";
import { watchHits } from "@/engine/explain";

const events = loadScenario("mixed");
const r = detect(events, "mixed");
const byId = new Map(events.map((e) => [e.id, e]));
const rulesOf = (c: { steps: { rule: string }[] }) => c.steps.map((s) => s.rule);

describe("mixed dataset", () => {
  it("matches the seeded generator exactly", () => {
    expect(events).toEqual(generateScenario("mixed"));
  });

  it("raw size, M- ids, unique ids, documentation and internal IPs only", () => {
    expect(events).toHaveLength(3500);
    expect(events[0].id).toBe("M-000001");
    expect(new Set(events.map((e) => e.id)).size).toBe(3500);
    for (const e of events) expect(e.ip).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$|^10\./);
  });

  it("no path contains a substring the machine guard blocks", () => {
    const blocked = [["e", "n", "v"].join(""), [".", "g", "i", "t"].join("")];
    for (const e of events) for (const b of blocked) expect(e.path.toLowerCase()).not.toContain(b);
  });
});

describe("mixed detection", () => {
  it("stats", () => {
    expect(r.hits).toHaveLength(9);
    expect(r.stats).toMatchObject({ raw: 3500, flagged: 85, dropped: 3415, droppedPct: 97.6, chains: 3 });
  });

  it("per-rule hit counts", () => {
    const n: Record<string, number> = {};
    for (const h of r.hits) n[h.rule] = (n[h.rule] ?? 0) + 1;
    expect(n).toEqual({
      R1_CRED_STUFFING: 1,
      R2_SUSPICIOUS_LOGIN: 1,
      R3_BULK_EXPORT: 2,
      R4_KEY_ABUSE: 1,
      R5_PRIVESC: 1,
      R6_PATH_SCAN: 1,
      R7_INJECTION: 1,
      R8_BRUTE_FORCE: 1,
    });
  });

  it("three chains: A, B and the scan, each with its own entities", () => {
    expect(r.chains.map(rulesOf)).toEqual([
      ["R1_CRED_STUFFING", "R2_SUSPICIOUS_LOGIN", "R3_BULK_EXPORT"],
      ["R4_KEY_ABUSE", "R5_PRIVESC", "R3_BULK_EXPORT"],
      ["R6_PATH_SCAN", "R7_INJECTION"],
    ]);
    const [a, b, s] = r.chains;
    expect(a.steps.map((x) => x.eventIds.length)).toEqual([12, 1, 3]);
    expect(a.entities).toEqual({ ips: ["203.0.113.7"], users: ["m.chen"], apiKeys: [] });
    expect(b.steps.map((x) => x.eventIds.length)).toEqual([6, 2, 6]);
    expect(b.entities).toEqual({ ips: ["198.51.100.23", "198.51.100.24", "198.51.100.25"], users: [], apiKeys: ["key_ci_7f3a"] });
    expect(s.steps.map((x) => x.eventIds.length)).toEqual([40, 6]);
    expect(s.entities).toEqual({ ips: ["203.0.113.66"], users: [], apiKeys: [] });
    for (const c of r.chains) expect(c.scenario).toBe("mixed");
  });

  it("A and B read exactly as in their own scenarios", () => {
    const a = detect(loadScenario("cred-stuffing"), "cred-stuffing").hits.map((h) => h.summary);
    const b = detect(loadScenario("api-key-abuse"), "api-key-abuse").hits.map((h) => h.summary);
    const mixed = r.hits.map((h) => h.summary);
    for (const s of [...a, ...b]) expect(mixed).toContain(s);
  });

  it("scan summaries", () => {
    const s6 = r.hits.find((h) => h.rule === "R6_PATH_SCAN")!;
    const s7 = r.hits.find((h) => h.rule === "R7_INJECTION")!;
    expect(s6.summary).toBe("203.0.113.66 probed 40 paths and got 40 not-found or forbidden answers in 47 s");
    expect(s7.summary).toBe("6 injection attempts (SQL injection, path traversal, script injection) from 203.0.113.66 in 2 min");
  });

  it("one watch hit: the lone R8 on o.adeyemi, no success afterwards", () => {
    const w = watchHits(r.hits, r.chains);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ rule: "R8_BRUTE_FORCE", entity: { kind: "user", value: "o.adeyemi" } });
    expect(w[0].eventIds).toHaveLength(9);
    expect(w[0].summary).toBe("9 failed logins on o.adeyemi from 198.51.100.77 in 3 min");
    const ok = events.filter((e) => e.ip === "198.51.100.77" && e.status === 200);
    expect(ok).toEqual([]);
  });

  it("every decoy stays silent: no flagged event outside the four stories", () => {
    const storyIps = new Set(["203.0.113.7", "203.0.113.66", "198.51.100.23", "198.51.100.24", "198.51.100.25", "198.51.100.77"]);
    const flagged = new Set(r.hits.flatMap((h) => h.eventIds));
    for (const id of flagged) expect(storyIps.has(byId.get(id)!.ip)).toBe(true);
    // The crawler (30 x 404 on 6 paths) and the forgotten password (4 failures) are present but unflagged.
    expect(events.filter((e) => e.ip === "192.0.2.240" && e.status === 404)).toHaveLength(30);
    expect(events.filter((e) => e.user === "j.park" && e.status === 401)).toHaveLength(4);
  });

  it("under 50 ms", () => {
    detect(events, "mixed");
    expect(detect(events, "mixed").stats.stage1Ms).toBeLessThan(50);
  });
});

describe("mixed as a plain access log", () => {
  it("R6 -> R7 chain survives toAccessLog -> parseUpload -> detect, query strings intact", () => {
    const parsed = parseUpload(toAccessLog(events), "access.log");
    expect(parsed).toHaveLength(3500);
    expect(parsed.map((e) => e.path)).toEqual(events.map((e) => e.path));
    const v = detect(parsed, "upload");
    const scan = v.chains.find((c) => c.steps[0].rule === "R6_PATH_SCAN");
    expect(scan && rulesOf(scan)).toEqual(["R6_PATH_SCAN", "R7_INJECTION"]);
    expect(scan!.steps.map((s) => s.eventIds.length)).toEqual([40, 6]);
    expect(scan!.entities.ips).toEqual(["203.0.113.66"]);
    // A (needs only IP, user and URL) also survives; B needs the API key and role, which the format cannot carry.
    expect(v.chains.map(rulesOf)).toEqual([
      ["R1_CRED_STUFFING", "R2_SUSPICIOUS_LOGIN", "R3_BULK_EXPORT"],
      ["R6_PATH_SCAN", "R7_INJECTION"],
    ]);
    expect(watchHits(v.hits, v.chains).map((h) => h.rule)).toEqual(["R8_BRUTE_FORCE"]);
  });
});
