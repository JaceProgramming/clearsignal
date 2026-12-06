// respond: H9 exec summary, at most 5 plain-text lines for Slack / KakaoTalk. Every number comes from the input.
import type { AuditEntry, ReportFn, ScenarioId } from "@/types";

const LABEL: Record<ScenarioId, string> = {
  "cred-stuffing": "Credential stuffing -> data exfiltration",
  "api-key-abuse": "API key abuse -> privilege escalation",
  normal: "Normal traffic",
  mixed: "Sample log with several attacks",
  upload: "Uploaded logs",
};

const hhmm = (iso: string) => iso.slice(11, 16);

/** Contained when the latest "Contain..." audit row is later than the latest "Attacker moved..." row (H8). */
export function containedAt(audit: AuditEntry[]): string | null {
  let contained: string | null = null;
  for (const e of audit) {
    if (/^contain/i.test(e.action)) contained = e.ts;
    else if (/^attacker (moved|switch)/i.test(e.action)) contained = null;
  }
  return contained;
}

export function buildBrief(input: Parameters<ReportFn>[0]): string {
  const { chain, assessment, plan, stats, audit } = input;
  const n = chain.steps.length;
  const who = [
    plan.attackerIps.length ? `IP ${plan.attackerIps.join(", ")}` : "",
    chain.entities.users.length ? `user ${chain.entities.users.join(", ")}` : "",
    chain.entities.apiKeys.length ? `key ${chain.entities.apiKeys.join(", ")}` : "",
  ].filter(Boolean).join("; ");
  const at = containedAt(audit);
  const noise = `${stats.dropped.toLocaleString("en-US")} of ${stats.raw.toLocaleString("en-US")} log events dropped as noise (${stats.droppedPct.toFixed(1)}%)`;

  const next: string[] = [];
  if (!at) next.push(`Contain now: block ${plan.attackerIps.length} IP${plan.attackerIps.length === 1 ? "" : "s"}, run ${plan.revokeCommands.length} revoke command${plan.revokeCommands.length === 1 ? "" : "s"}`);
  if (chain.entities.users.length) next.push(`reset password for ${chain.entities.users.join(", ")}`);
  if (chain.entities.apiKeys.length) next.push(`rotate ${chain.entities.apiKeys.join(", ")}`);
  if (chain.steps.some((s) => s.rule === "R3_BULK_EXPORT")) next.push("treat exported data as leaked");

  return [
    `[Risk ${assessment.riskScore}/100] ${LABEL[chain.scenario]}: ${n} step${n === 1 ? "" : "s"}, ${hhmm(chain.startTs)}-${hhmm(chain.endTs)} UTC`,
    `What happened: ${chain.steps.map((s) => s.title).join(" -> ")}`,
    `Who: ${who || "unknown"}`,
    `Status: ${at ? `CONTAINED at ${hhmm(at)} UTC` : "ACTIVE BREACH, not contained"}. ${noise}`,
    `Next: ${next.join("; ") || "review the incident report"}`,
  ].join("\n");
}
