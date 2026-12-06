// respond: H8 attacker pivot. After containment the attacker switches to a fresh IP in the same /24
// and sprays logins again; in dataset time, so detect() correlates it into the same chain.
import type { AttackChain, LogEvent } from "@/types";

export const PIVOT_COUNT = 12;
export const PIVOT_INTERVAL_MS = 800;
export const PIVOT_GAP_MS = 2 * 60_000;

/** First address .1-.254 in the /24 of `ip` that no event uses. */
export function freshIp(ip: string, events: LogEvent[]): string | null {
  const prefix = ip.split(".").slice(0, 3).join(".");
  const used = new Set(events.map((e) => e.ip));
  for (let h = 1; h <= 254; h++) if (!used.has(`${prefix}.${h}`)) return `${prefix}.${h}`;
  return null;
}

export function pivotStream(chain: AttackChain, events: LogEvent[]): { delayMs: number; event: LogEvent }[] {
  const r1 = chain.steps.find((s) => s.rule === "R1_CRED_STUFFING");
  if (!r1) return [];
  const r1Ids = new Set(r1.eventIds);
  const r1Events = events.filter((e) => r1Ids.has(e.id));
  const fromIp = r1Events[0]?.ip ?? chain.entities.ips.find((ip) => !ip.startsWith("10."));
  if (!fromIp) return [];
  const ip = freshIp(fromIp, events);
  if (!ip) return [];
  // The accounts sprayed in the R1 step (chain.entities.users only holds the breached one, and R1 needs >= 5).
  const users = [...new Set(r1Events.map((e) => e.user).filter((u): u is string => !!u))];
  const pool = users.length ? users : chain.entities.users;
  if (!pool.length) return [];
  const ua = r1Events[0]?.ua;
  const t0 = Date.parse(chain.endTs) + PIVOT_GAP_MS;

  return Array.from({ length: PIVOT_COUNT }, (_, n) => {
    const event: LogEvent = {
      id: `P-${String(n + 1).padStart(3, "0")}`,
      ts: new Date(t0 + n * PIVOT_INTERVAL_MS).toISOString(),
      ip,
      user: pool[n % pool.length],
      method: "POST",
      path: "/login",
      status: 401,
      bytes: r1Events[0]?.bytes ?? 0,
    };
    if (ua) event.ua = ua;
    return { delayMs: n * PIVOT_INTERVAL_MS, event };
  });
}
