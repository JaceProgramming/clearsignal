// End-to-end counts per scenario: docs/DETECTION.md §4 is the oracle.
import { describe, expect, it } from "vitest";
import { loadScenario } from "@/data/scenarios";
import { generateScenario } from "@/data/generate";
import { detect } from "@/engine/detect";

describe("committed datasets", () => {
  it.each(["cred-stuffing", "api-key-abuse", "normal"] as const)("%s matches the seeded generator exactly", (id) => {
    expect(loadScenario(id)).toEqual(generateScenario(id));
  });

  it("raw counts", () => {
    expect(loadScenario("cred-stuffing")).toHaveLength(1240);
    expect(loadScenario("api-key-abuse")).toHaveLength(1180);
    expect(loadScenario("normal")).toHaveLength(1050);
  });

  it("uses only documentation and internal IP ranges", () => {
    for (const id of ["cred-stuffing", "api-key-abuse", "normal"] as const) {
      for (const e of loadScenario(id)) expect(e.ip).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$|^10\./);
    }
  });

  it("ids are unique", () => {
    const ev = loadScenario("cred-stuffing");
    expect(new Set(ev.map((e) => e.id)).size).toBe(ev.length);
  });
});

describe("scenario A: cred-stuffing", () => {
  const events = loadScenario("cred-stuffing");
  const r = detect(events, "cred-stuffing");

  it("stats", () => {
    expect(r.hits).toHaveLength(3);
    expect(r.stats).toMatchObject({ raw: 1240, flagged: 16, dropped: 1224, droppedPct: 98.7, chains: 1 });
  });

  it("one chain R1 -> R2 -> R3", () => {
    const [c] = r.chains;
    expect(c.steps.map((s) => s.rule)).toEqual(["R1_CRED_STUFFING", "R2_SUSPICIOUS_LOGIN", "R3_BULK_EXPORT"]);
    expect(c.steps.map((s) => s.index)).toEqual([1, 2, 3]);
    expect(c.steps.map((s) => s.eventIds.length)).toEqual([12, 1, 3]);
    expect(c.entities.ips).toEqual(["203.0.113.7"]);
    expect(c.entities.users).toEqual(["m.chen"]);
    expect(c.scenario).toBe("cred-stuffing");
  });

  it("hit details", () => {
    const byRule = Object.fromEntries(r.hits.map((h) => [h.rule, h]));
    expect(byRule.R1_CRED_STUFFING.entity).toEqual({ kind: "ip", value: "203.0.113.7" });
    const users = new Set(byRule.R1_CRED_STUFFING.eventIds.map((id) => events.find((e) => e.id === id)!.user));
    expect(users.size).toBe(8);
    expect(byRule.R1_CRED_STUFFING.summary).toBe("12 failed logins across 8 users from 203.0.113.7 in 50 s");
    expect(byRule.R2_SUSPICIOUS_LOGIN.entity).toEqual({ kind: "user", value: "m.chen" });
    expect(byRule.R2_SUSPICIOUS_LOGIN.summary).toContain("2 min after");
    expect(byRule.R3_BULK_EXPORT.entity).toEqual({ kind: "user", value: "m.chen" });
    expect(byRule.R3_BULK_EXPORT.summary).toBe("m.chen exported 3 files (60 MB) in 3 min");
  });
});

describe("scenario B: api-key-abuse", () => {
  const r = detect(loadScenario("api-key-abuse"), "api-key-abuse");

  it("stats", () => {
    expect(r.hits).toHaveLength(3);
    expect(r.stats).toMatchObject({ raw: 1180, flagged: 14, dropped: 1166, droppedPct: 98.8, chains: 1 });
  });

  it("one chain R4 -> R5 -> R3 on the key", () => {
    const [c] = r.chains;
    expect(c.steps.map((s) => s.rule)).toEqual(["R4_KEY_ABUSE", "R5_PRIVESC", "R3_BULK_EXPORT"]);
    expect(c.steps.map((s) => s.eventIds.length)).toEqual([6, 2, 6]);
    expect(c.entities.apiKeys).toEqual(["key_ci_7f3a"]);
    expect(c.entities.ips).toEqual(["198.51.100.23", "198.51.100.24", "198.51.100.25"]);
    for (const h of r.hits) expect(h.entity).toEqual({ kind: "apiKey", value: "key_ci_7f3a" });
  });
});

describe("scenario C: normal", () => {
  it("zero false positives", () => {
    const r = detect(loadScenario("normal"), "normal");
    expect(r.hits).toHaveLength(0);
    expect(r.chains).toHaveLength(0);
    expect(r.stats).toMatchObject({ raw: 1050, flagged: 0, dropped: 1050, droppedPct: 100, chains: 0 });
  });
});

describe("determinism and performance", () => {
  it("same input, same output (ignoring timing)", () => {
    const ev = loadScenario("cred-stuffing");
    const a = detect(ev, "cred-stuffing");
    const b = detect([...ev].reverse(), "cred-stuffing");
    expect({ ...a, stats: { ...a.stats, stage1Ms: 0 } }).toEqual({ ...b, stats: { ...b.stats, stage1Ms: 0 } });
  });

  it("5,000 events in under 50 ms", () => {
    const base = [
      ...loadScenario("cred-stuffing"),
      ...loadScenario("api-key-abuse"),
      ...loadScenario("normal"),
    ];
    const big = [...base, ...base.slice(0, 5000 - base.length)].map((e, i) => ({ ...e, id: `P-${i}` }));
    expect(big).toHaveLength(5000);
    detect(big, "upload"); // warm-up
    const r = detect(big, "upload");
    expect(r.stats.stage1Ms).toBeLessThan(50);
  });

  it("empty input", () => {
    const r = detect([], "upload");
    expect(r.stats).toMatchObject({ raw: 0, flagged: 0, dropped: 0, chains: 0 });
  });
});
