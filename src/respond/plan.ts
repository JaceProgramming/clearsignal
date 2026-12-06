// respond: remediation actions for the Containment Drawer (SPEC M4).
import type { AttackChain, LogEvent, PlanFn } from "@/types";

const isInternal = (ip: string) => ip.startsWith("10.");

/** Attacker IPs: the chain's IPs, else the IPs of its flagged events; internal 10/8 never blocked. */
export function attackerIps(chain: AttackChain, events: LogEvent[]): string[] {
  let ips = chain.entities.ips;
  if (ips.length === 0) {
    const ids = new Set(chain.steps.flatMap((s) => s.eventIds));
    ips = events.filter((e) => ids.has(e.id)).map((e) => e.ip);
  }
  return [...new Set(ips)].filter((ip) => !isInternal(ip)).sort();
}

function sessionsOf(chain: AttackChain, events: LogEvent[]): string[] {
  const ids = new Set(chain.steps.flatMap((s) => s.eventIds));
  return [...new Set(events.filter((e) => ids.has(e.id) && e.sessionId).map((e) => e.sessionId as string))].sort();
}

export const buildPlan: PlanFn = (chain, events) => {
  const ips = attackerIps(chain, events);
  const nginxRule = [
    `# Signal in the Noise: block attacker IPs for chain ${chain.id}`,
    ...ips.map((ip) => `deny ${ip};`),
    "allow all;",
  ].join("\n");
  const wafRule = ips.length
    ? `(ip.src in {${ips.join(" ")}}) => action: block`
    : "# no external attacker IP to block";

  const revokeCommands: string[] = [];
  for (const s of sessionsOf(chain, events))
    revokeCommands.push(`curl -X DELETE https://app.example.test/admin/sessions/${s}`);
  for (const u of chain.entities.users) {
    revokeCommands.push(`curl -X DELETE "https://app.example.test/admin/sessions?user=${u}"`);
    revokeCommands.push(`curl -X POST https://app.example.test/admin/users/${u}/force-password-reset`);
  }
  for (const k of chain.entities.apiKeys)
    revokeCommands.push(`curl -X POST https://app.example.test/admin/api-keys/${k}/revoke`);

  return { chainId: chain.id, attackerIps: ips, nginxRule, wafRule, revokeCommands };
};
