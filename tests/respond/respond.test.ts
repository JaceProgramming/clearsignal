import { describe, expect, it } from "vitest";
import { buildPlan } from "@/respond/plan";
import { buildReport } from "@/respond/report";
import { attackerStream } from "@/respond/attackerStream";
import { assess, setLiveCaller } from "@/ai/assess";

setLiveCaller(null); // cache path; never call the network in tests
import type { AuditEntry } from "@/types";
import { chainA, chainB } from "./fixtures";

describe("buildPlan", () => {
  it("scenario A: blocks 203.0.113.7, revokes m.chen's session", () => {
    const { chain, events } = chainA();
    const p = buildPlan(chain, events);
    expect(p.chainId).toBe(chain.id);
    expect(p.attackerIps).toEqual(["203.0.113.7"]);
    expect(p.nginxRule).toContain("deny 203.0.113.7;");
    expect(p.wafRule).toContain("203.0.113.7");
    expect(p.revokeCommands.join("\n")).toContain("s-att");
    expect(p.revokeCommands.join("\n")).toContain("m.chen");
  });

  it("scenario B: blocks 3 IPs, revokes the key, never blocks internal 10/8", () => {
    const c = chainB();
    c.entities.ips = [...c.entities.ips, "10.0.4.12"];
    const p = buildPlan(c, []);
    expect(p.attackerIps).toEqual(["198.51.100.23", "198.51.100.24", "198.51.100.25"]);
    expect(p.nginxRule.match(/^deny /gm)).toHaveLength(3);
    expect(p.nginxRule).not.toContain("10.0.4.12");
    expect(p.wafRule).toBe("(ip.src in {198.51.100.23 198.51.100.24 198.51.100.25}) => action: block");
    expect(p.revokeCommands).toEqual(["curl -X POST https://app.example.test/admin/api-keys/key_ci_7f3a/revoke"]);
  });

  it("falls back to flagged event IPs when the chain lists none", () => {
    const { chain, events } = chainA();
    const p = buildPlan({ ...chain, entities: { ...chain.entities, ips: [] } }, events);
    expect(p.attackerIps).toEqual(["203.0.113.7"]);
  });
});

describe("attackerStream (D10)", () => {
  it("1 per 800 ms for 15 s, all 403 from attacker IPs", () => {
    const start = "2026-12-08T09:40:00.000Z";
    const s = attackerStream(chainA().chain, start);
    expect(s).toHaveLength(Math.floor(15000 / 800));
    s.forEach((x, i) => {
      expect(x.delayMs).toBe((i + 1) * 800);
      expect(x.event.status).toBe(403);
      expect(x.event.ip).toBe("203.0.113.7");
      expect(Date.parse(x.event.ts) - Date.parse(start)).toBe(x.delayMs);
    });
    expect(new Set(s.map((x) => x.event.id)).size).toBe(s.length);
    expect(s.at(-1)!.delayMs).toBeLessThanOrEqual(15000);
  });

  it("scenario B rotates the 3 attacker IPs and carries the key", () => {
    const s = attackerStream(chainB(), "2026-12-08T10:20:00.000Z");
    expect(new Set(s.map((x) => x.event.ip))).toEqual(new Set(chainB().entities.ips));
    expect(s.every((x) => x.event.apiKey === "key_ci_7f3a")).toBe(true);
  });

  it("is deterministic", () => {
    expect(attackerStream(chainB(), "2026-12-08T10:20:00.000Z")).toEqual(attackerStream(chainB(), "2026-12-08T10:20:00.000Z"));
  });
});

describe("buildReport", () => {
  it("contains chain, MITRE, timeline, actions and audit", async () => {
    const { chain, events, stats } = chainA();
    const assessment = await assess(chain, events);
    const plan = buildPlan(chain, events);
    const audit: AuditEntry[] = [
      { ts: "2026-12-08T09:41:00.000Z", actor: "analyst", action: "Contain Threat", detail: "blocked 203.0.113.7" },
      { ts: "2026-12-08T09:41:05.000Z", actor: "analyst", action: "Copied Nginx rule" },
    ];
    const md = buildReport({ chain, assessment, plan, stats, audit });
    expect(md).toMatch(/^# Incident report: Credential stuffing -> Login from attacker IP -> Bulk data export/);
    for (const id of ["T1110.004", "T1078", "T1567"]) expect(md).toContain(`| ${id} |`);
    expect(md).toContain("Risk score: **92/100**");
    expect(md).toContain("cached");
    expect(md).toContain("1,240 raw events, 16 flagged, 98.7% dropped");
    expect(md).toContain("deny 203.0.113.7;");
    expect(md).toContain("## Timeline");
    expect(md).toContain("| 3 |");
    expect(md).toContain("| 2026-12-08T09:41:00.000Z | analyst | Contain Threat | blocked 203.0.113.7 |");
  });

  it("says when there is no audit yet", async () => {
    const { chain, events, stats } = chainA();
    const md = buildReport({ chain, assessment: await assess(chain, events), plan: buildPlan(chain, events), stats, audit: [] });
    expect(md).toContain("No analyst actions recorded.");
  });
});
