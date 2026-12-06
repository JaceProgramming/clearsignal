// Typed mocks for the ui lane (ported from docs/design/prototype/js/data.js).
// Deterministic (seeded). Used until /api/analyze lands, and as an offline fallback.
// This is NOT the detection engine: hits are tagged at generation time.
import type {
  AnalyzeResponse, AttackChain, AttackerStreamFn, AiAssessment, Economics, LogEvent,
  RemediationPlan, RuleHit, RuleId, ScenarioId,
} from "@/types";

type MockScenario = Exclude<ScenarioId, "upload" | "mixed">;

export interface MockDataset {
  events: LogEvent[];
  response: AnalyzeResponse;
  plans: RemediationPlan[];
}

interface RawEv extends Omit<LogEvent, "id" | "ts"> { _t: number; _rule?: RuleId }

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = Date.UTC(2026, 11, 8, 14, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();
const UA = ["Mozilla/5.0 (Macintosh) Safari/17.6", "Mozilla/5.0 (Windows NT 10.0) Chrome/131", "Mozilla/5.0 (iPhone) Mobile/15E148"];
const USERS = ["a.kim", "b.ortiz", "c.wright", "f.dubois", "g.haddad", "i.novak", "k.osei", "n.ito", "o.berg", "p.shah", "q.lin", "v.costa", "w.adeyemi", "y.tanaka", "z.weber", "a.silva", "j.park", "finance.lee"];
const PATHS: [LogEvent["method"], string, number][] = [
  ["GET", "/api/products", 200], ["GET", "/api/products?page=2", 200], ["GET", "/api/cart", 200],
  ["POST", "/api/cart/items", 201], ["GET", "/api/orders", 200], ["GET", "/api/orders/1182", 200],
  ["GET", "/api/profile", 200], ["PATCH", "/api/profile", 200], ["GET", "/api/search?q=invoice", 200],
  ["GET", "/static/app.js", 304], ["GET", "/img/hero.webp", 304], ["GET", "/health", 200],
  ["POST", "/api/tickets", 201], ["GET", "/api/invoices/2026-11", 200],
];

function background(rand: () => number, count: number): RawEv[] {
  const out: RawEv[] = [];
  const span = 40 * 60 * 1000;
  const push = (e: RawEv) => out.push(e);
  const sess = () => "s-" + Math.floor(rand() * 0xffffff).toString(16).padStart(6, "0");
  const t0 = DAY + 5 * 60 * 1000;
  ["g.haddad", "k.osei", "p.shah"].forEach((u, i) => push({ ip: "192.0.2.50", user: u, method: "POST", path: "/login", status: 401, bytes: 312, ua: UA[1], role: "user", _t: t0 + i * 15000 }));
  for (let i = 0; i < 4; i++) push({ ip: "192.0.2.77", user: "j.park", method: "POST", path: "/login", status: 401, bytes: 312, ua: UA[0], role: "user", _t: t0 + 60000 + i * 50000 });
  push({ ip: "192.0.2.77", user: "j.park", method: "POST", path: "/login", status: 200, bytes: 540, ua: UA[0], role: "user", sessionId: sess(), _t: t0 + 330000 });
  push({ ip: "192.0.2.201", user: "a.silva", method: "POST", path: "/login", status: 200, bytes: 540, ua: UA[2], role: "user", sessionId: sess(), _t: t0 + 420000 });
  push({ ip: "192.0.2.10", user: "it.admin", method: "PUT", path: "/admin/users/u-2001/role", status: 200, bytes: 410, ua: UA[0], role: "admin", sessionId: sess(), _t: t0 + 600000 });
  push({ ip: "192.0.2.31", user: "finance.lee", method: "GET", path: "/export/ledger-2026.csv", status: 200, bytes: 45000000, ua: UA[1], role: "user", sessionId: sess(), _t: t0 + 900000 });
  push({ ip: "192.0.2.44", user: "v.costa", method: "GET", path: "/export/my-orders.csv", status: 200, bytes: 84000, ua: UA[0], role: "user", sessionId: sess(), _t: t0 + 1000000 });
  push({ ip: "192.0.2.45", user: "n.ito", method: "GET", path: "/export/tickets.csv", status: 200, bytes: 52000, ua: UA[1], role: "user", sessionId: sess(), _t: t0 + 1100000 });
  push({ ip: "10.0.4.12", apiKey: "key_ci_7f3a", method: "GET", path: "/api/builds/latest", status: 200, bytes: 2200, ua: "ci-runner/3.4", role: "service", _t: t0 + 1200000 });
  push({ ip: "192.0.2.88", apiKey: "key_ci_7f3a", method: "GET", path: "/api/builds/latest", status: 200, bytes: 2200, ua: "curl/8.7.1", role: "service", _t: t0 + 1260000 });
  for (let i = 0; i < 60; i++) push({ ip: "10.0.7.3", user: "svc-sync", method: "GET", path: "/api/sync", status: 200, bytes: 1800, ua: "svc-sync/1.2", role: "service", _t: t0 + 1500000 + i * 1000 });
  for (let i = 0; i < 30; i++) push({ ip: "192.0.2.250", method: "GET", path: "/wp-login.php?x=" + i, status: 404, bytes: 150, ua: "Mozilla/5.0 (compatible; crawler/2.1)", _t: t0 + 1700000 + i * 900 });
  while (out.length < count) {
    const u = USERS[Math.floor(rand() * USERS.length)];
    const [method, path, status] = PATHS[Math.floor(rand() * PATHS.length)];
    push({ ip: "192.0.2." + (11 + Math.floor(rand() * 180)), user: u, role: "user", method, path, status, bytes: 400 + Math.floor(rand() * 38000), ua: UA[Math.floor(rand() * UA.length)], _t: DAY + Math.floor(rand() * span) });
  }
  return out;
}

function attackA(): RawEv[] {
  const ip = "203.0.113.7", ua = "python-requests/2.32.3", base = DAY + 20 * 60 * 1000;
  const users = ["m.chen", "r.gupta", "t.nguyen", "l.rossi", "s.okafor", "d.kowalski", "e.martin", "h.sato"];
  const ev: RawEv[] = [];
  for (let i = 0; i < 12; i++) ev.push({ ip, user: users[i % 8], method: "POST", path: "/login", status: 401, bytes: 312, ua, _t: base + Math.round((i * 50000) / 11), _rule: "R1_CRED_STUFFING" });
  const lastFail = base + 50000;
  ev.push({ ip, user: "m.chen", sessionId: "s-a71c03", role: "user", method: "POST", path: "/login", status: 200, bytes: 540, ua, _t: lastFail + 120000, _rule: "R2_SUSPICIOUS_LOGIN" });
  ["customers", "invoices", "contacts"].forEach((f, i) => ev.push({ ip, user: "m.chen", sessionId: "s-a71c03", role: "user", method: "GET", path: "/export/" + f + ".csv", status: 200, bytes: 20000000, ua, _t: lastFail + 180000 + i * 80000, _rule: "R3_BULK_EXPORT" }));
  return ev;
}

function attackB(): RawEv[] {
  const key = "key_ci_7f3a", ua = "Go-http-client/2.0", base = DAY + 12 * 60 * 1000;
  const ips = ["198.51.100.23", "198.51.100.24", "198.51.100.25"];
  const ev: RawEv[] = [];
  for (let i = 0; i < 6; i++) ev.push({ ip: ips[i % 3], apiKey: key, role: "service", method: "GET", path: "/api/builds?limit=100", status: 200, bytes: 4100, ua, _t: base + i * 90000, _rule: "R4_KEY_ABUSE" });
  ev.push({ ip: ips[2], apiKey: key, role: "service", method: "PUT", path: "/admin/users/u-1042/role", status: 200, bytes: 380, ua, _t: base + 560000, _rule: "R5_PRIVESC" });
  ev.push({ ip: ips[2], apiKey: key, role: "service", method: "POST", path: "/admin/users", status: 200, bytes: 420, ua, _t: base + 600000, _rule: "R5_PRIVESC" });
  ["customers", "invoices", "contacts", "orders", "users", "payments"].forEach((f, i) => ev.push({ ip: ips[i % 3], apiKey: key, role: "service", method: "GET", path: "/export/" + f + ".csv", status: 200, bytes: 12000000, ua, _t: base + 700000 + i * 40000, _rule: "R3_BULK_EXPORT" }));
  return ev;
}

function finalize(prefix: string, raw: RawEv[]) {
  raw.sort((a, b) => a._t - b._t);
  const events: LogEvent[] = [];
  const ruleOf = new Map<string, RuleId>();
  raw.forEach((r, i) => {
    const id = prefix + "-" + String(i + 1).padStart(6, "0");
    const { _t, _rule, ...rest } = r;
    events.push({ id, ts: iso(_t), ...rest });
    if (_rule) ruleOf.set(id, _rule);
  });
  return { events, ruleOf };
}

const TITLES: Record<RuleId, string> = {
  R1_CRED_STUFFING: "Credential stuffing", R2_SUSPICIOUS_LOGIN: "Login from attacker IP", R3_BULK_EXPORT: "Bulk data export",
  R4_KEY_ABUSE: "API key used from many IPs", R5_PRIVESC: "Privilege escalation",
  R6_PATH_SCAN: "Site scan", R7_INJECTION: "Injection attempts", R8_BRUTE_FORCE: "Password guessing on one account",
};
const mb = (b: number) => Math.round(b / 1e6) + " MB";
const secs = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 1000);
type Summ = Partial<Record<RuleId, { entity: RuleHit["entity"]; text: (e: LogEvent[], f: LogEvent, l: LogEvent) => string }>>;

function buildHits(events: LogEvent[], ruleOf: Map<string, RuleId>, order: RuleId[], s: Summ): RuleHit[] {
  return order.map((rule, i) => {
    const evs = events.filter((e) => ruleOf.get(e.id) === rule);
    const first = evs[0], last = evs[evs.length - 1];
    return { id: "hit-" + (i + 1), rule, entity: s[rule]!.entity, firstTs: first.ts, lastTs: last.ts, eventIds: evs.map((e) => e.id), summary: s[rule]!.text(evs, first, last) };
  });
}

// economics, same method as DETECTION §5 (respond owns the real one)
const tok = (e: LogEvent) => Math.ceil(JSON.stringify(e).length / 4);
function estimate(events: number, input: number, output: number) {
  const over = input > 100000;
  const usd = (input * (over ? 0.5 : 0.1) + output * (over ? 2.5 : 0.5)) / 1e6;
  return { events, estTokens: input, estUsd: usd, estSeconds: input === 0 ? 0 : 0.6 + input / 20000 + output / 150 };
}
function mockEconomics(events: LogEvent[], flagged: Set<string>, chains: AttackChain[]): Economics {
  const withoutFilter = estimate(events.length, events.reduce((s, e) => s + tok(e), 0) + 400, 800);
  let withFilter = estimate(0, 0, 0);
  if (chains.length) {
    const f = events.filter((e) => flagged.has(e.id));
    const steps = chains.reduce((s, c) => s + c.steps.length, 0);
    withFilter = estimate(f.length, f.reduce((s, e) => s + tok(e), 0) + 60 * steps + 400, 400);
  }
  return { withoutFilter, withFilter, pricingNote: "mock: claude-haiku-5-5 at $0.10 / $0.50 per 1M tokens" };
}

function build(scenario: MockScenario): MockDataset {
  const rand = mulberry32({ "cred-stuffing": 11, "api-key-abuse": 22, normal: 33 }[scenario]);
  let ds: ReturnType<typeof finalize>;
  let hits: RuleHit[] = [];
  let chain: AttackChain | null = null;
  let assessment: AiAssessment | null = null;
  let plan: RemediationPlan | null = null;

  if (scenario === "cred-stuffing") {
    ds = finalize("A", background(rand, 1224).concat(attackA()));
    hits = buildHits(ds.events, ds.ruleOf, ["R1_CRED_STUFFING", "R2_SUSPICIOUS_LOGIN", "R3_BULK_EXPORT"], {
      R1_CRED_STUFFING: { entity: { kind: "ip", value: "203.0.113.7" }, text: (e, f, l) => `${e.length} failed logins from 203.0.113.7 across ${new Set(e.map((x) => x.user)).size} users in ${secs(f.ts, l.ts)} s.` },
      R2_SUSPICIOUS_LOGIN: { entity: { kind: "user", value: "m.chen" }, text: (_e, f) => `m.chen logged in successfully from ${f.ip} after the failures.` },
      R3_BULK_EXPORT: { entity: { kind: "user", value: "m.chen" }, text: (e, f, l) => `m.chen exported ${e.length} files (${mb(e.reduce((s, x) => s + x.bytes, 0))}) in ${Math.round(secs(f.ts, l.ts) / 60)} min.` },
    });
    chain = { id: "chain-A1", scenario, steps: [], startTs: "", endTs: "", entities: { ips: ["203.0.113.7"], users: ["m.chen"], apiKeys: [] } };
    assessment = {
      chainId: "chain-A1", riskScore: 92, source: "cache", stage2Ms: 3,
      impact: "An automated credential-stuffing run from 203.0.113.7 tried leaked passwords against several accounts and got into m.chen. Within minutes the attacker exported customer, invoice and contact lists. Treat m.chen as compromised and assume that customer data has left the company.",
      mitre: [
        { id: "T1110.004", name: "Credential Stuffing", tactic: "Credential Access" },
        { id: "T1078", name: "Valid Accounts", tactic: "Initial Access" },
        { id: "T1567", name: "Exfiltration Over Web Service", tactic: "Exfiltration" },
      ],
    };
    plan = {
      chainId: "chain-A1", attackerIps: ["203.0.113.7"],
      nginxRule: "# Signal in the Noise · chain-A1\ndeny 203.0.113.7;",
      wafRule: "SecRule REMOTE_ADDR \"@ipMatch 203.0.113.7\" \\\n  \"id:900101,phase:1,deny,status:403,msg:'sitn chain-A1'\"",
      revokeCommands: ["app-admin sessions revoke --user m.chen --all", "app-admin users force-reset --user m.chen"],
    };
  } else if (scenario === "api-key-abuse") {
    ds = finalize("B", background(rand, 1166).concat(attackB()));
    hits = buildHits(ds.events, ds.ruleOf, ["R4_KEY_ABUSE", "R5_PRIVESC", "R3_BULK_EXPORT"], {
      R4_KEY_ABUSE: { entity: { kind: "apiKey", value: "key_ci_7f3a" }, text: (e, f, l) => `CI key key_ci_7f3a used from ${new Set(e.map((x) => x.ip)).size} unknown IPs in ${Math.round(secs(f.ts, l.ts) / 60)} min.` },
      R5_PRIVESC: { entity: { kind: "apiKey", value: "key_ci_7f3a" }, text: (e) => `The service key made ${e.length} admin changes: a role change and a new admin user.` },
      R3_BULK_EXPORT: { entity: { kind: "apiKey", value: "key_ci_7f3a" }, text: (e, f, l) => `key_ci_7f3a exported ${e.length} files (${mb(e.reduce((s, x) => s + x.bytes, 0))}) in ${Math.round(secs(f.ts, l.ts) / 60)} min.` },
    });
    const ips = ["198.51.100.23", "198.51.100.24", "198.51.100.25"];
    chain = { id: "chain-B1", scenario, steps: [], startTs: "", endTs: "", entities: { ips, users: [], apiKeys: ["key_ci_7f3a"] } };
    assessment = {
      chainId: "chain-B1", riskScore: 88, source: "cache", stage2Ms: 3,
      impact: "The CI API key key_ci_7f3a leaked and is being used from three unknown IPs. The attacker used it to change a user role and create a new admin account, then exported bulk data. Revoke the key, remove the new admin and review what was exported.",
      mitre: [
        { id: "T1552.001", name: "Credentials In Files", tactic: "Credential Access" },
        { id: "T1078.004", name: "Cloud Accounts", tactic: "Initial Access" },
        { id: "T1098", name: "Account Manipulation", tactic: "Persistence" },
        { id: "T1567", name: "Exfiltration Over Web Service", tactic: "Exfiltration" },
      ],
    };
    plan = {
      chainId: "chain-B1", attackerIps: ips,
      nginxRule: "# Signal in the Noise · chain-B1\n" + ips.map((i) => `deny ${i};`).join("\n"),
      wafRule: `SecRule REMOTE_ADDR "@ipMatch ${ips.join(",")}" \\\n  "id:900102,phase:1,deny,status:403,msg:'sitn chain-B1'"`,
      revokeCommands: ["app-admin keys revoke key_ci_7f3a", "app-admin users delete --created-by key_ci_7f3a --since 14:00Z"],
    };
  } else {
    ds = finalize("C", background(rand, 1050));
  }

  const flagged = new Set(hits.flatMap((h) => h.eventIds));
  if (chain) {
    chain.steps = hits.map((h, i) => ({ index: i + 1, rule: h.rule, title: TITLES[h.rule], summary: h.summary, ts: h.firstTs, eventIds: h.eventIds }));
    chain.startTs = hits[0].firstTs;
    chain.endTs = hits[hits.length - 1].lastTs;
  }
  const chains = chain ? [chain] : [];
  const raw = ds.events.length;
  const response: AnalyzeResponse = {
    stats: { raw, flagged: flagged.size, dropped: raw - flagged.size, droppedPct: Math.round(((raw - flagged.size) / raw) * 1000) / 10, chains: chains.length, stage1Ms: 0 },
    hits, chains,
    assessments: assessment ? [assessment] : [],
    economics: mockEconomics(ds.events, flagged, chains),
  };
  return { events: ds.events, response, plans: plan ? [plan] : [] };
}

const cache = new Map<MockScenario, MockDataset>();
/** 'mixed' has no mock of its own: it falls back to scenario A. */
export function mockDataset(scenario: Exclude<ScenarioId, "upload">): MockDataset {
  const s: MockScenario = scenario === "mixed" ? "cred-stuffing" : scenario;
  let d = cache.get(s);
  if (!d) { d = build(s); cache.set(s, d); }
  return d;
}

/** Mock of respond's AttackerStreamFn (D10: 1 per 800 ms for 15 s). */
export const mockAttackerStream: AttackerStreamFn = (chain, startTs) => {
  const startMs = Date.parse(startTs);
  const cred = chain.scenario === "cred-stuffing";
  const tries: [LogEvent["method"], string, string?][] = cred
    ? [["POST", "/login", chain.entities.users[0]], ["GET", "/export/customers.csv", chain.entities.users[0]], ["POST", "/login"]]
    : [["GET", "/export/payments.csv"], ["POST", "/admin/users"], ["GET", "/api/builds?limit=100"]];
  const out: { delayMs: number; event: LogEvent }[] = [];
  for (let i = 0, t = 800; t <= 15000; i++, t += 800) {
    const [method, path, user] = tries[i % tries.length];
    const ev: LogEvent = { id: "S-" + String(i + 1).padStart(6, "0"), ts: iso(startMs + t), ip: chain.entities.ips[i % chain.entities.ips.length], method, path, status: 403, bytes: 0, ua: cred ? "python-requests/2.32.3" : "Go-http-client/2.0" };
    if (user) ev.user = user; else if (chain.entities.apiKeys[0]) ev.apiKey = chain.entities.apiKeys[0];
    out.push({ delayMs: t, event: ev });
  }
  return out;
};
