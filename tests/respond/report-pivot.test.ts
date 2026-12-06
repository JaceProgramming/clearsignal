import { describe, expect, it } from "vitest";
import { buildReport, pivots } from "@/respond/report";
import { buildPlan } from "@/respond/plan";
import { pivotStream } from "@/respond/pivot";
import { assess, setLiveCaller } from "@/ai/assess";
import { loadScenario } from "@/data/scenarios";
import { detect } from "@/engine/detect";
import type { AuditEntry } from "@/types";

setLiveCaller(null);

describe("buildReport with an attacker pivot (H8)", () => {
  it("adds a pivot section, a timeline row and both IPs in the actions", async () => {
    const events = loadScenario("cred-stuffing");
    const first = detect(events, "cred-stuffing").chains[0];
    const pivot = pivotStream(first, events).map((p) => p.event);
    const newIp = pivot[0].ip;
    const all = [...events, ...pivot];
    const r = detect(all, "cred-stuffing");
    const chain = r.chains[0];
    const plan = buildPlan(chain, all);
    const audit: AuditEntry[] = [
      { ts: "2026-12-06T12:01:00.000Z", actor: "analyst", action: "Contain Threat", detail: "blocked 203.0.113.7" },
      { ts: "2026-12-06T12:02:00.000Z", actor: "system", action: `Attacker moved to ${newIp}: step 4 added` },
      { ts: "2026-12-06T12:03:00.000Z", actor: "analyst", action: "Contain Threat", detail: `blocked 203.0.113.7, ${newIp}` },
    ];
    const md = buildReport({ chain, assessment: await assess(chain, all), plan, stats: r.stats, audit });

    expect(pivots(audit)).toEqual([{ ts: "2026-12-06T12:02:00.000Z", ip: newIp, detail: undefined }]);
    expect(md).toContain("## Attacker pivot");
    expect(md).toContain(`the attacker moved to ${newIp}`);
    expect(md).toContain("contained again at 2026-12-06T12:03:00.000Z");
    expect(md).toContain(`| pivot | 2026-12-06T12:02:00.000Z (analyst clock) | Attacker moved to ${newIp} |`);
    expect(md).toContain("| 4 |");
    expect(md).toContain("deny 203.0.113.7;");
    expect(md).toContain(`deny ${newIp};`);
    expect(md).toContain(`- Attacker IPs: ${plan.attackerIps.join(", ")}`);
  });

  it("says not contained when the move is the last word", async () => {
    const events = loadScenario("cred-stuffing");
    const r = detect(events, "cred-stuffing");
    const chain = r.chains[0];
    const audit: AuditEntry[] = [
      { ts: "2026-12-06T12:01:00.000Z", actor: "analyst", action: "Contain Threat" },
      { ts: "2026-12-06T12:02:00.000Z", actor: "system", action: "Attacker moved to 203.0.113.1" },
    ];
    const md = buildReport({ chain, assessment: await assess(chain, events), plan: buildPlan(chain, events), stats: r.stats, audit });
    expect(md).toContain("NOT contained after the move");
  });

  it("no pivot row, no pivot section", async () => {
    const events = loadScenario("cred-stuffing");
    const r = detect(events, "cred-stuffing");
    const chain = r.chains[0];
    const md = buildReport({ chain, assessment: await assess(chain, events), plan: buildPlan(chain, events), stats: r.stats, audit: [] });
    expect(md).not.toContain("Attacker pivot");
    expect(md).not.toContain("| pivot |");
  });
});
