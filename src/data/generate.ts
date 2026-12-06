// Seeded generator for the four bundled scenarios (docs/DETECTION.md §4).
// Deterministic: same seed, same events, same ids. Synthetic data only:
// documentation IP ranges, fictional handles, no real hosts or keys.
// Regenerate the committed JSON with: node src/data/gen-cli.ts
import type { HttpMethod, LogEvent, ScenarioId } from "../types";

export type BundledScenario = Exclude<ScenarioId, "upload">;

type Draft = Omit<LogEvent, "id">;

const DAY = Date.parse("2026-12-08T08:00:00.000Z");
const SPAN = 3 * 60 * 60 * 1000;
const SEC = 1000;
const MIN = 60 * SEC;

export const TARGET_RAW: Record<BundledScenario, number> = {
  "cred-stuffing": 1240,
  "api-key-abuse": 1180,
  normal: 1050,
  mixed: 3500,
};

const PREFIX: Record<BundledScenario, string> = { "cred-stuffing": "A", "api-key-abuse": "B", normal: "N", mixed: "M" };
const SEED: Record<BundledScenario, number> = { "cred-stuffing": 1101, "api-key-abuse": 2202, normal: 3303, mixed: 4404 };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const USERS = [
  "m.chen", "a.silva", "j.park", "finance.lee", "r.okafor", "t.nguyen", "s.kowalski", "l.moreau",
  "d.haddad", "e.rossi", "k.ito", "p.mehta", "h.berg", "c.alvarez", "n.kim", "o.adeyemi",
  "f.dubois", "g.larsen", "b.santos", "v.petrov", "y.tanaka", "z.ali", "i.novak", "w.smith",
  "q.huang", "x.garcia", "u.yilmaz", "r.costa", "s.jensen", "m.lopez",
];
const OFFICE_NAT = "192.0.2.50"; // shared by the first 25 users
const BROWSER_UAS = [
  "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0",
  "Mozilla/5.0 (Macintosh) Safari/605.1",
  "Mozilla/5.0 (X11; Linux) Firefox/133.0",
  "Mozilla/5.0 (iPhone) Mobile/15E148",
];
const CI_KEY = "key_ci_7f3a";
const CI_IP = "10.0.4.12";

const userIdx = (u: string) => USERS.indexOf(u);
const homeIp = (u: string) => `192.0.2.${100 + userIdx(u)}`;
const sessionOf = (u: string) => `sess-${(0x3a00 + userIdx(u) * 37).toString(16)}`;
const uaOf = (u: string) => BROWSER_UAS[userIdx(u) % BROWSER_UAS.length];

function userEvent(u: string, t: number, ip: string, method: HttpMethod, path: string, status: number, bytes: number): Draft {
  return { ts: iso(t), ip, user: u, sessionId: sessionOf(u), role: "user", method, path, status, bytes, ua: uaOf(u) };
}

function iso(t: number): string {
  return new Date(t).toISOString();
}

/** Decoys from DETECTION §4 scenario C. Each sits just under a threshold. Mixed into every scenario. */
function decoys(): Draft[] {
  const out: Draft[] = [];
  // Crawler 404s: 30 GET 404s from one IP (no rule watches 404s).
  const crawlerPaths = ["/wp-login.php", "/wp-admin/setup.php", "/phpmyadmin/", "/backup.zip", "/old/index.php", "/xmlrpc.php"];
  for (let k = 0; k < 30; k++) {
    out.push({ ts: iso(DAY + 20 * MIN + k * 3 * SEC), ip: "192.0.2.240", method: "GET", path: crawlerPaths[k % crawlerPaths.length], status: 404, bytes: 162, ua: "Mozilla/5.0 (compatible; ExampleBot/1.0)" });
  }
  // CI key: normal traffic from 10.0.4.12, plus a developer laptop within 10 min (2 IPs < 3).
  for (let k = 0; k < 20; k++) {
    const path = k % 2 === 0 ? `/api/builds/${4100 + k}` : "/api/artifacts";
    out.push({ ts: iso(DAY + 5 * MIN + k * 2 * MIN), ip: CI_IP, apiKey: CI_KEY, role: "service", method: k % 2 === 0 ? "GET" : "POST", path, status: k % 2 === 0 ? 200 : 201, bytes: 2400 + k * 13, ua: "ci-runner/3.2" });
  }
  for (let k = 0; k < 2; k++) {
    out.push({ ts: iso(DAY + 30 * MIN + k * MIN), ip: "192.0.2.88", apiKey: CI_KEY, role: "service", method: "GET", path: "/api/builds/4118", status: 200, bytes: 2310, ua: BROWSER_UAS[1] });
  }
  // Office NAT: 3 typo failures by 3 users within 60 s, each followed by a success.
  [5, 6, 7].forEach((ui, k) => {
    const u = USERS[ui];
    const t = DAY + 40 * MIN + [0, 20, 45][k] * SEC;
    out.push(userEvent(u, t, OFFICE_NAT, "POST", "/login", 401, 310));
    out.push(userEvent(u, t + 30 * SEC, OFFICE_NAT, "POST", "/login", 200, 512));
  });
  // Real admin changes a role.
  out.push({ ts: iso(DAY + 50 * MIN), ip: "10.0.1.5", user: "ops.admin", sessionId: "sess-ad01", role: "admin", method: "PUT", path: "/admin/users/u-2001/role", status: 200, bytes: 640, ua: BROWSER_UAS[0] });
  // Routine exports.
  out.push(userEvent("r.okafor", DAY + 60 * MIN, OFFICE_NAT, "GET", "/export/report-q3.csv", 200, 850_000));
  out.push(userEvent("t.nguyen", DAY + 140 * MIN, homeIp("t.nguyen"), "GET", "/export/contacts-team.csv", 200, 120_000));
  // Forgotten password: 4 failures then success from home within 6 min.
  for (let k = 0; k < 4; k++) out.push(userEvent("j.park", DAY + 70 * MIN + k * MIN, homeIp("j.park"), "POST", "/login", 401, 310));
  out.push(userEvent("j.park", DAY + 75 * MIN, homeIp("j.park"), "POST", "/login", 200, 512));
  // Big legit export: 45 MB in one request.
  out.push(userEvent("finance.lee", DAY + 80 * MIN, OFFICE_NAT, "GET", "/export/ledger-2026.csv", 200, 45_000_000));
  // Travelling user: login from a never-seen IP, no failures.
  out.push(userEvent("a.silva", DAY + 100 * MIN, "192.0.2.230", "POST", "/login", 200, 512));
  out.push(userEvent("a.silva", DAY + 101 * MIN, "192.0.2.230", "GET", "/dashboard", 200, 18_400));
  // Nightly cron burst: 60 GET /api/sync in 1 min.
  for (let k = 0; k < 60; k++) {
    out.push({ ts: iso(DAY + 150 * MIN + k * SEC), ip: "10.0.2.5", user: "svc-sync", role: "service", method: "GET", path: "/api/sync", status: 200, bytes: 980, ua: "svc-sync/1.4" });
  }
  return out;
}

const BROWSE: { method: HttpMethod; path: (r: () => number) => string; status: number; bytes: [number, number]; w: number }[] = [
  { method: "GET", path: () => "/dashboard", status: 200, bytes: [12_000, 24_000], w: 20 },
  { method: "GET", path: (r) => `/api/items/${1000 + Math.floor(r() * 900)}`, status: 200, bytes: [600, 4_000], w: 30 },
  { method: "GET", path: () => "/api/items", status: 200, bytes: [3_000, 9_000], w: 15 },
  { method: "GET", path: () => "/static/app.js", status: 304, bytes: [0, 0], w: 10 },
  { method: "POST", path: () => "/api/notes", status: 201, bytes: [200, 900], w: 8 },
  { method: "PATCH", path: (r) => `/api/items/${1000 + Math.floor(r() * 900)}`, status: 200, bytes: [300, 1_200], w: 6 },
  { method: "GET", path: () => "/api/profile", status: 200, bytes: [400, 1_100], w: 6 },
  { method: "POST", path: () => "/login", status: 200, bytes: [512, 512], w: 5 },
];
const BROWSE_TOTAL = BROWSE.reduce((s, b) => s + b.w, 0);

function browsing(n: number, r: () => number): Draft[] {
  const out: Draft[] = [];
  for (let k = 0; k < n; k++) {
    const u = USERS[Math.floor(r() * USERS.length)];
    const ip = userIdx(u) < 25 && r() < 0.7 ? OFFICE_NAT : homeIp(u);
    let pick = r() * BROWSE_TOTAL;
    let b = BROWSE[0];
    for (const cand of BROWSE) {
      if (pick < cand.w) { b = cand; break; }
      pick -= cand.w;
    }
    const bytes = b.bytes[0] + Math.floor(r() * (b.bytes[1] - b.bytes[0] + 1));
    out.push(userEvent(u, DAY + Math.floor(r() * SPAN), ip, b.method, b.path(r), b.status, bytes));
  }
  return out;
}

/** Scenario A: 16 events. R1 (12) -> R2 (1) -> R3 (3). */
function attackA(): Draft[] {
  const ip = "203.0.113.7";
  const ua = "python-requests/2.31.0";
  const victims = ["m.chen", "s.kowalski", "l.moreau", "d.haddad", "e.rossi", "k.ito", "p.mehta", "h.berg"];
  const t0 = DAY + 90 * MIN;
  const out: Draft[] = [];
  for (let k = 0; k < 12; k++) {
    out.push({ ts: iso(t0 + k * 4545), ip, user: victims[k % victims.length], method: "POST", path: "/login", status: 401, bytes: 310, ua });
  }
  const lastFail = t0 + 11 * 4545;
  const login = lastFail + 2 * MIN;
  const sess = "sess-9f0c";
  out.push({ ts: iso(login), ip, user: "m.chen", sessionId: sess, role: "user", method: "POST", path: "/login", status: 200, bytes: 512, ua });
  ["/export/customers.csv", "/export/invoices.csv", "/export/contacts.csv"].forEach((path, k) => {
    out.push({ ts: iso(login + MIN + k * 90 * SEC), ip, user: "m.chen", sessionId: sess, role: "user", method: "GET", path, status: 200, bytes: 20_000_000, ua });
  });
  return out;
}

/** Scenario B: 14 events. R4 (6) -> R5 (2) -> R3 (6). The key is the only principal. */
function attackB(): Draft[] {
  const ua = "curl/8.4.0";
  const t0 = DAY + 120 * MIN;
  const base = { apiKey: CI_KEY, role: "service" as const, ua };
  const out: Draft[] = [];
  const ips = ["198.51.100.23", "198.51.100.24", "198.51.100.25"];
  const r4Times = [0, 1.5, 3, 4.5, 6.5, 8];
  const r4Paths = ["/api/projects", "/api/users", "/api/projects/77", "/api/users?role=admin", "/api/tokens", "/api/settings"];
  r4Times.forEach((m, k) => {
    out.push({ ...base, ts: iso(t0 + m * MIN), ip: ips[k % 3], method: "GET", path: r4Paths[k], status: 200, bytes: 1_800 + k * 120 });
  });
  const attacker = ips[2];
  out.push({ ...base, ts: iso(t0 + 20 * MIN), ip: attacker, method: "PUT", path: "/admin/users/u-1042/role", status: 200, bytes: 640 });
  out.push({ ...base, ts: iso(t0 + 22 * MIN), ip: attacker, method: "POST", path: "/admin/users", status: 200, bytes: 720 });
  ["customers", "invoices", "contacts", "orders", "payments", "employees"].forEach((name, k) => {
    out.push({ ...base, ts: iso(t0 + 25 * MIN + k * 48 * SEC), ip: attacker, method: "GET", path: `/export/${name}.csv`, status: 200, bytes: 12_000_000 });
  });
  return out;
}

// Probe paths for the scanner. None contains a substring the machine guard blocks (checked in tests).
const PROBE_PATHS = [
  "/wp-admin/", "/wp-login.php", "/phpmyadmin/", "/pma/", "/backup.sql", "/backup.zip", "/db.sql", "/dump.sql",
  "/config.php.bak", "/config.php~", "/wp-config.php.bak", "/server-status", "/server-info", "/admin.php",
  "/administrator/", "/manager/html", "/cgi-bin/test.cgi", "/shell.php", "/cmd.php", "/upload.php", "/uploads/",
  "/old/", "/test.php", "/info.php", "/phpinfo.php", "/.htaccess", "/.htpasswd", "/.svn/entries", "/.DS_Store",
  "/web.config", "/api/v1/debug", "/actuator/health", "/console", "/solr/admin", "/jenkins/login", "/owa/",
  "/xmlrpc.php", "/sites/default/settings.php", "/storage/logs/laravel.log", "/debug/default/view",
];
const INJECTIONS: { path: string; status: number }[] = [
  { path: "/products?id=1%20UNION%20SELECT%20username,password%20FROM%20users", status: 500 },
  { path: "/search?q=%27%20or%201%3D1--", status: 200 },
  { path: "/item?id=1%20AND%20sleep(5)", status: 200 },
  { path: "/download?file=../../../etc/passwd", status: 400 },
  { path: "/download?file=..%2F..%2F..%2Fetc%2Fpasswd", status: 400 },
  { path: "/comment?text=%3Cscript%3Ealert(1)%3C/script%3E", status: 400 },
];

/** Mixed story 3: 46 events. R6 (40 probes in 47 s) -> R7 (6 injection requests over about 2 min). */
function attackScan(): Draft[] {
  const ip = "203.0.113.66";
  const ua = "Mozilla/5.0 (compatible; ScanBot/2.0)";
  const t0 = DAY + 160 * MIN;
  const out: Draft[] = PROBE_PATHS.map((path, k) => ({
    ts: iso(t0 + k * 1200),
    ip,
    method: "GET" as const,
    path,
    status: /^\/\.|^\/server-/.test(path) ? 403 : 404,
    bytes: 162,
    ua,
  }));
  const t1 = t0 + (PROBE_PATHS.length - 1) * 1200 + 90 * SEC;
  INJECTIONS.forEach(({ path, status }, k) => {
    out.push({ ts: iso(t1 + k * 25 * SEC), ip, method: "GET", path, status, bytes: status === 200 ? 1_400 : 380, ua });
  });
  return out;
}

/** Mixed story 4: 9 failed logins on one account from one IP, no success. A lone R8 hit, no chain. */
function bruteLone(): Draft[] {
  const t0 = DAY + 45 * MIN;
  return Array.from({ length: 9 }, (_, k) => ({
    ts: iso(t0 + k * 25 * SEC),
    ip: "198.51.100.77",
    user: "o.adeyemi",
    method: "POST" as const,
    path: "/login",
    status: 401,
    bytes: 310,
    ua: "python-requests/2.31.0",
  }));
}

function attacks(id: BundledScenario): Draft[] {
  if (id === "cred-stuffing") return attackA();
  if (id === "api-key-abuse") return attackB();
  if (id === "mixed") return [...attackA(), ...attackB(), ...attackScan(), ...bruteLone()];
  return [];
}

export function generateScenario(id: BundledScenario): LogEvent[] {
  const r = mulberry32(SEED[id]);
  const fixed = [...decoys(), ...attacks(id)];
  const drafts = [...fixed, ...browsing(TARGET_RAW[id] - fixed.length, r)];
  const ordered = drafts
    .map((d, i) => ({ d, i, t: Date.parse(d.ts) }))
    .sort((a, b) => a.t - b.t || a.i - b.i);
  return ordered.map(({ d }, n) => ({ id: `${PREFIX[id]}-${String(n + 1).padStart(6, "0")}`, ...d }));
}
