import { describe, expect, it } from "vitest";
import { buildBrief, containedAt } from "@/respond/brief";
import { buildPlan } from "@/respond/plan";
import { assess, setLiveCaller } from "@/ai/assess";
import { loadScenario } from "@/data/scenarios";
import { detect } from "@/engine/detect";
import type { AuditEntry, ScenarioId } from "@/types";

setLiveCaller(null);

async function input(id: Exclude<ScenarioId, "upload" | "normal">, audit: AuditEntry[]) {
  const events = loadScenario(id);
  const r = detect(events, id);
  const chain = r.chains[0];
  return { chain, assessment: await assess(chain, events), plan: buildPlan(chain, events), stats: r.stats, audit };
}

const CONTAIN: AuditEntry = { ts: "2026-12-06T12:01:30.000Z", actor: "analyst", action: "Contain Threat", detail: "blocked 203.0.113.7" };

describe("buildBrief (H9)", () => {
  it("A, not contained: 5 plain lines, numbers from the input", async () => {
    const inp = await input("cred-stuffing", []);
    const lines = buildBrief(inp).split("\n");
    expect(lines).toHaveLength(5);
    expect(lines[0]).toContain(`Risk ${inp.assessment.riskScore}/100`);
    expect(lines[0]).toContain(`${inp.chain.steps.length} steps`);
    expect(lines[1]).toBe(`What happened: ${inp.chain.steps.map((s) => s.title).join(" -> ")}`);
    expect(lines[2]).toContain("203.0.113.7");
    expect(lines[2]).toContain("m.chen");
    expect(lines[3]).toContain("ACTIVE BREACH");
    expect(lines[3]).toContain(`${inp.stats.dropped.toLocaleString("en-US")} of ${inp.stats.raw.toLocaleString("en-US")}`);
    expect(lines[3]).toContain(`${inp.stats.droppedPct.toFixed(1)}%`);
    expect(lines[4]).toContain(`run ${inp.plan.revokeCommands.length} revoke`);
    for (const l of lines) expect(l).not.toMatch(/^\||^#|\*\*/);
  });

  it("A, contained: status shows the containment time", async () => {
    const lines = buildBrief(await input("cred-stuffing", [CONTAIN])).split("\n");
    expect(lines[3]).toContain("CONTAINED at 12:01 UTC");
    expect(lines[4]).not.toContain("Contain now");
  });

  it("B: names the key and the 3 IPs", async () => {
    const inp = await input("api-key-abuse", [CONTAIN]);
    const text = buildBrief(inp);
    expect(text).toContain("key_ci_7f3a");
    for (const ip of inp.plan.attackerIps) expect(text).toContain(ip);
    expect(text).toContain("rotate key_ci_7f3a");
    expect(text.split("\n").length).toBeLessThanOrEqual(5);
  });

  it("a pivot after Contain reopens the breach until contained again", () => {
    const moved: AuditEntry = { ts: "2026-12-06T12:03:00.000Z", actor: "system", action: "Attacker moved to 203.0.113.2" };
    expect(containedAt([CONTAIN])).toBe(CONTAIN.ts);
    expect(containedAt([CONTAIN, moved])).toBeNull();
    const again = { ...CONTAIN, ts: "2026-12-06T12:04:00.000Z" };
    expect(containedAt([CONTAIN, moved, again])).toBe(again.ts);
  });
});
