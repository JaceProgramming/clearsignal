import type { AttackChain, LogEvent, RuleHit, Stage1Stats } from "@/types";

export function bg(n: number, startMs = Date.UTC(2026, 11, 8, 9, 0, 0)): LogEvent[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `N-${String(i).padStart(6, "0")}`,
    ts: new Date(startMs + i * 1000).toISOString(),
    ip: `192.0.2.${(i % 200) + 1}`,
    user: `user${i % 40}`,
    sessionId: `s-${i % 90}`,
    role: "user",
    method: "GET",
    path: "/api/orders?page=2",
    status: 200,
    bytes: 1834,
    ua: "Mozilla/5.0 (Macintosh)",
  }));
}

// Scenario A shaped chain (DETECTION §4).
export function chainA(): { events: LogEvent[]; hits: RuleHit[]; chain: AttackChain; stats: Stage1Stats } {
  const t0 = Date.UTC(2026, 11, 8, 9, 30, 0);
  const iso = (s: number) => new Date(t0 + s * 1000).toISOString();
  const ip = "203.0.113.7";
  const users = ["a.lee", "b.kim", "c.wu", "d.ng", "e.ito", "f.roy", "g.diaz", "m.chen"];
  const fails: LogEvent[] = Array.from({ length: 12 }, (_, i) => ({
    id: `A-90${String(i).padStart(4, "0")}`, ts: iso(i * 4), ip, user: users[i % 8],
    method: "POST", path: "/login", status: 401, bytes: 120, ua: "Mozilla/5.0 (X11; Linux x86_64) python-requests/2.31",
  }));
  const login: LogEvent = { id: "A-901000", ts: iso(44 + 120), ip, user: "m.chen", sessionId: "s-att", role: "user", method: "POST", path: "/login", status: 200, bytes: 512, ua: "Mozilla/5.0 (X11; Linux x86_64) python-requests/2.31" };
  const exps: LogEvent[] = ["customers", "invoices", "contacts"].map((f, i) => ({
    id: `A-90200${i}`, ts: iso(200 + i * 50), ip, user: "m.chen", sessionId: "s-att", role: "user",
    method: "GET", path: `/export/${f}.csv`, status: 200, bytes: 20_000_000, ua: "Mozilla/5.0 (X11; Linux x86_64) python-requests/2.31",
  }));
  const attack = [...fails, login, ...exps];
  const events = [...bg(1224), ...attack];
  const hits: RuleHit[] = [
    { id: "H1", rule: "R1_CRED_STUFFING", entity: { kind: "ip", value: ip }, firstTs: fails[0].ts, lastTs: fails[11].ts, eventIds: fails.map((e) => e.id), summary: `12 failed logins across 8 users from ${ip} in 44 s` },
    { id: "H2", rule: "R2_SUSPICIOUS_LOGIN", entity: { kind: "user", value: "m.chen" }, firstTs: login.ts, lastTs: login.ts, eventIds: [login.id], summary: `m.chen logged in from ${ip} 2 min after the failures` },
    { id: "H3", rule: "R3_BULK_EXPORT", entity: { kind: "user", value: "m.chen" }, firstTs: exps[0].ts, lastTs: exps[2].ts, eventIds: exps.map((e) => e.id), summary: "m.chen exported 60 MB in 3 files within 100 s" },
  ];
  const titles = ["Credential stuffing", "Login from attacker IP", "Bulk data export"];
  const chain: AttackChain = {
    id: "chain-1", scenario: "cred-stuffing",
    steps: hits.map((h, i) => ({ index: i + 1, rule: h.rule, title: titles[i], summary: h.summary, ts: h.firstTs, eventIds: h.eventIds })),
    entities: { ips: [ip], users: ["m.chen"], apiKeys: [] }, startTs: fails[0].ts, endTs: exps[2].ts,
  };
  const stats: Stage1Stats = { raw: 1240, flagged: 16, dropped: 1224, droppedPct: 98.7, chains: 1, stage1Ms: 3.2 };
  return { events, hits, chain, stats };
}

export function chainB(): AttackChain {
  return {
    id: "chain-b", scenario: "api-key-abuse",
    steps: [
      { index: 1, rule: "R4_KEY_ABUSE", title: "API key used from many IPs", summary: "key_ci_7f3a used from 3 IPs in 8 min", ts: "2026-12-08T10:00:00.000Z", eventIds: ["B-1"] },
      { index: 2, rule: "R5_PRIVESC", title: "Privilege escalation", summary: "key_ci_7f3a changed a user role", ts: "2026-12-08T10:09:00.000Z", eventIds: ["B-2"] },
      { index: 3, rule: "R3_BULK_EXPORT", title: "Bulk data export", summary: "key_ci_7f3a exported 72 MB", ts: "2026-12-08T10:12:00.000Z", eventIds: ["B-3"] },
    ],
    entities: { ips: ["198.51.100.23", "198.51.100.24", "198.51.100.25"], users: [], apiKeys: ["key_ci_7f3a"] },
    startTs: "2026-12-08T10:00:00.000Z", endTs: "2026-12-08T10:16:00.000Z",
  };
}

// Round 3: the new R6 -> R7 chain of the mixed log (site scan, then injection attempts).
export function chainScan(): AttackChain {
  const ip = "203.0.113.88";
  return {
    id: "chain-scan", scenario: "mixed",
    steps: [
      { index: 1, rule: "R6_PATH_SCAN", title: "Site scan", summary: `${ip} got 40 not-found answers on 40 paths in 52 s`, ts: "2026-12-08T11:00:00.000Z", eventIds: Array.from({ length: 40 }, (_, i) => `M-S${i}`) },
      { index: 2, rule: "R7_INJECTION", title: "Injection attempts", summary: `${ip} sent 6 injection requests`, ts: "2026-12-08T11:01:00.000Z", eventIds: Array.from({ length: 6 }, (_, i) => `M-I${i}`) },
    ],
    entities: { ips: [ip], users: [], apiKeys: [] },
    startTs: "2026-12-08T11:00:00.000Z", endTs: "2026-12-08T11:02:00.000Z",
  };
}

/** Same chain, as it comes out of the mixed log (scenario 'mixed'). */
export const asMixed = (c: AttackChain, id = c.id): AttackChain => ({ ...c, id, scenario: "mixed" });

/** A lone R8 watch hit. */
export function bruteHit(): RuleHit {
  return {
    id: "H8", rule: "R8_BRUTE_FORCE", entity: { kind: "user", value: "j.park" },
    firstTs: "2026-12-08T12:00:00.000Z", lastTs: "2026-12-08T12:03:00.000Z",
    eventIds: Array.from({ length: 9 }, (_, i) => `M-B${i}`),
    summary: "9 failed logins on j.park from 198.51.100.77 in 3 min",
  };
}
