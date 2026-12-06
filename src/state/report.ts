// Fallback Markdown report while respond's buildReport is a stub.
import type { AiAssessment, AttackChain, AuditEntry, RemediationPlan, Stage1Stats } from "@/types";

export function fallbackReport({ chain, assessment: a, plan: p, stats: st, audit }: { chain: AttackChain; assessment: AiAssessment; plan: RemediationPlan; stats: Stage1Stats; audit: AuditEntry[] }): string {
  return [
    `# Incident report: ${chain.id}`, "",
    `- Risk score: ${a.riskScore}/100 · AI source: ${a.source === "cache" ? "cached" : "live"}`,
    `- Entities: ${[...chain.entities.ips, ...chain.entities.users, ...chain.entities.apiKeys].join(", ")}`, "",
    "## Impact", "", a.impact, "",
    "## Timeline", "", "| # | Time (UTC) | Step | What happened | Rule | Events |", "|---|---|---|---|---|---|",
    ...chain.steps.map((s) => `| ${s.index} | ${s.ts} | ${s.title} | ${s.summary} | ${s.rule} | ${s.eventIds.length} |`), "",
    "## MITRE ATT&CK", "", ...a.mitre.map((m) => `- ${m.id} ${m.name} (${m.tactic})`), "",
    "## Detection", "", `- Raw events: ${st.raw} · flagged: ${st.flagged} · dropped: ${st.dropped} (${st.droppedPct}%) · chains: ${st.chains}`, "",
    "## Remediation", "", "```nginx", p.nginxRule, "```", "", "```", p.wafRule, "```", "", "```sh", ...p.revokeCommands, "```", "",
    "## Audit log", "", "| Time | Actor | Action | Detail |", "|---|---|---|---|",
    ...audit.slice().reverse().map((e) => `| ${e.ts} | ${e.actor} | ${e.action} | ${e.detail ?? ""} |`), "",
    "_Synthetic data._", "",
  ].join("\n");
}
