// respond: post-containment attacker traffic (D10: 1 per 800 ms for 15 s).
// delayMs is the offset from startTs (the Contain click), not the gap to the previous event.
import type { AttackChain, AttackerStreamFn, HttpMethod, LogEvent, RuleId } from "@/types";

export const STREAM_INTERVAL_MS = 800;
export const STREAM_DURATION_MS = 15_000;

const REQUEST: Record<RuleId, { method: HttpMethod; path: string }> = {
  R1_CRED_STUFFING: { method: "POST", path: "/login" },
  R2_SUSPICIOUS_LOGIN: { method: "POST", path: "/login" },
  R3_BULK_EXPORT: { method: "GET", path: "/export/customers.csv" },
  R4_KEY_ABUSE: { method: "GET", path: "/api/v1/orders" },
  R5_PRIVESC: { method: "PUT", path: "/admin/users/u-1042/role" },
  R6_PATH_SCAN: { method: "GET", path: "/phpmyadmin/index.php" },
  R7_INJECTION: { method: "GET", path: "/search?q=1%27%20or%201%3D1--" },
  R8_BRUTE_FORCE: { method: "POST", path: "/login" },
};

function event(chain: AttackChain, n: number, ts: string): LogEvent {
  const ips = chain.entities.ips.filter((ip) => !ip.startsWith("10."));
  const step = chain.steps[n % chain.steps.length];
  const req = step ? REQUEST[step.rule] : REQUEST.R1_CRED_STUFFING;
  const e: LogEvent = {
    id: `X-${chain.id}-${String(n + 1).padStart(3, "0")}`,
    ts,
    ip: ips.length ? ips[n % ips.length] : "203.0.113.7",
    method: req.method,
    path: req.path,
    status: 403,
    bytes: 0,
    ua: "python-requests/2.31",
  };
  if (chain.entities.users[0]) e.user = chain.entities.users[0];
  if (chain.entities.apiKeys[0]) e.apiKey = chain.entities.apiKeys[0];
  return e;
}

export const attackerStream: AttackerStreamFn = (chain, startTs) => {
  const t0 = Date.parse(startTs);
  const out: { delayMs: number; event: LogEvent }[] = [];
  for (let n = 0, d = STREAM_INTERVAL_MS; d <= STREAM_DURATION_MS; n++, d += STREAM_INTERVAL_MS)
    out.push({ delayMs: d, event: event(chain, n, new Date(t0 + d).toISOString()) });
  return out;
};
