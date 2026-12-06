import { describe, expect, it } from "vitest";
import { pivotStream, freshIp } from "@/respond/pivot";
import { buildPlan } from "@/respond/plan";
import { loadScenario } from "@/data/scenarios";
import { detect } from "@/engine/detect";

describe("pivotStream (H8)", () => {
  const events = loadScenario("cred-stuffing");
  const chain = detect(events, "cred-stuffing").chains[0];
  const pivot = pivotStream(chain, events);

  it("12 failed logins from the first unused IP in the attacker's /24", () => {
    expect(pivot).toHaveLength(12);
    const ip = freshIp("203.0.113.7", events)!;
    expect(ip.startsWith("203.0.113.")).toBe(true);
    expect(events.some((e) => e.ip === ip)).toBe(false);
    pivot.forEach((p, n) => {
      expect(p.event.id).toBe(`P-${String(n + 1).padStart(3, "0")}`);
      expect(p.delayMs).toBe(n * 800);
      expect(Date.parse(p.event.ts)).toBe(Date.parse(chain.endTs) + 120_000 + n * 800);
      expect(p.event).toMatchObject({ ip, method: "POST", path: "/login", status: 401 });
    });
    expect(new Set(pivot.map((p) => p.event.user)).size).toBeGreaterThanOrEqual(5);
  });

  it("detect(A + pivot) keeps 1 chain, now 4 steps, the new step is R1 on the new IP", () => {
    const all = [...events, ...pivot.map((p) => p.event)];
    const r = detect(all, "cred-stuffing");
    expect(r.chains).toHaveLength(1);
    const c = r.chains[0];
    expect(c.steps).toHaveLength(chain.steps.length + 1);
    expect(c.steps).toHaveLength(4);
    const last = c.steps[3];
    expect(last.rule).toBe("R1_CRED_STUFFING");
    expect(last.eventIds.every((id) => id.startsWith("P-"))).toBe(true);
    const ip = pivot[0].event.ip;
    expect(c.entities.ips).toContain(ip);
    expect(buildPlan(c, all).attackerIps).toEqual(["203.0.113.7", ip].sort());
  });

  it("scenario B (no R1 step) returns []", () => {
    const b = loadScenario("api-key-abuse");
    expect(pivotStream(detect(b, "api-key-abuse").chains[0], b)).toEqual([]);
  });

  it("is deterministic", () => {
    expect(pivotStream(chain, events)).toEqual(pivot);
  });
});
