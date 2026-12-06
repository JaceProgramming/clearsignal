// Stage 1: rules R1-R8 + correlation into chains (docs/DETECTION.md §2-§3; R6-R8 from docs/ROUND3.md).
// Pure and deterministic: no I/O, no wall clock, no randomness. Time comes from LogEvent.ts only.
// performance.now() is used solely to report stage1Ms (D17).
import type { AttackChain, ChainStep, DetectFn, Entity, LogEvent, RuleHit, RuleId, ScenarioId } from "@/types";

const SEC = 1000;
const MIN = 60 * SEC;
export const WINDOWS = {
  R1: 60 * SEC,
  R2: 15 * MIN,
  R3: 5 * MIN,
  R4: 10 * MIN,
  R5: 10 * MIN, // groups repeated admin calls by one principal into one hit
  R6: 60 * SEC,
  R7: 5 * MIN,
  R8: 5 * MIN,
  LINK: 30 * MIN,
} as const;
export const THRESHOLDS = {
  R1_FAILS: 10,
  R1_USERS: 5,
  R3_REQUESTS: 20,
  R3_BYTES: 50_000_000,
  R4_IPS: 3,
  R5_CALLS: 1,
  R6_RESPONSES: 15,
  R6_PATHS: 15,
  R7_REQUESTS: 3,
  R8_FAILS: 8,
} as const;
const MAX_STEPS = 6;

export const STEP_TITLES: Record<RuleId, string> = {
  R1_CRED_STUFFING: "Credential stuffing",
  R2_SUSPICIOUS_LOGIN: "Login from attacker IP",
  R3_BULK_EXPORT: "Bulk data export",
  R4_KEY_ABUSE: "API key used from many IPs",
  R5_PRIVESC: "Privilege escalation",
  R6_PATH_SCAN: "Site scan",
  R7_INJECTION: "Injection attempts",
  R8_BRUTE_FORCE: "Password guessing on one account",
};

interface Ev {
  e: LogEvent;
  t: number;
}

interface RawHit {
  rule: RuleId;
  entity: Entity;
  events: Ev[];
  summary: string;
}

const is2xx = (s: number) => s >= 200 && s < 300;

/** R6 counts these as probe misses. */
export const isProbeMiss = (e: LogEvent) => e.status === 404 || e.status === 403;

/** R8 counts these as failed logins (same shape as R1). */
export const isFailedLogin = (e: LogEvent) => e.method === "POST" && e.path === "/login" && e.status === 401;

const INJECTION: { kind: "SQL injection" | "path traversal" | "script injection"; re: RegExp }[] = [
  { kind: "SQL injection", re: /union\s+(all\s+)?select|'\s*or\s+1\s*=\s*1|sleep\s*\(/ },
  { kind: "path traversal", re: /\.\.[/\\]|\/etc\/passwd/ },
  { kind: "script injection", re: /<script/ },
];

/** Path + query, lower-cased and URL-decoded once ('+' read as a space). Malformed escapes stay raw. */
function decodeOnce(path: string): string {
  const p = path.replace(/\+/g, " ");
  try {
    return decodeURIComponent(p).toLowerCase();
  } catch {
    return p.toLowerCase();
  }
}

/** R7: which injection family a request path matches, if any. */
export function injectionKind(path: string): (typeof INJECTION)[number]["kind"] | undefined {
  const d = decodeOnce(path);
  return INJECTION.find((x) => x.re.test(d))?.kind;
}

function groupBy(list: Ev[], key: (x: Ev) => string | undefined): Map<string, Ev[]> {
  const m = new Map<string, Ev[]>();
  for (const x of list) {
    const k = key(x);
    if (k === undefined) continue;
    const g = m.get(k);
    if (g) g.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/**
 * Sliding inclusive window over a ts-sorted list. Every window that satisfies `fires` contributes its
 * events; overlapping firing windows merge into one cluster (one hit that keeps extending).
 */
function clusters(list: Ev[], windowMs: number, fires: (win: Ev[]) => boolean): Ev[][] {
  const out: { from: number; to: number }[] = [];
  let i = 0;
  for (let j = 0; j < list.length; j++) {
    while (list[j].t - list[i].t > windowMs) i++;
    if (!fires(list.slice(i, j + 1))) continue;
    const cur = out[out.length - 1];
    if (cur && i <= cur.to) cur.to = j;
    else out.push({ from: i, to: j });
  }
  return out.map(({ from, to }) => list.slice(from, to + 1));
}

const distinct = (win: Ev[], f: (e: LogEvent) => string | undefined) =>
  new Set(win.map((x) => f(x.e)).filter((v): v is string => v !== undefined)).size;

function fmtDuration(ms: number): string {
  if (ms < 120 * SEC) return `${Math.round(ms / SEC)} s`;
  return `${Math.round(ms / MIN)} min`;
}

function fmtBytes(b: number): string {
  if (b >= 1_000_000) return `${Math.round(b / 100_000) / 10} MB`;
  if (b >= 1_000) return `${Math.round(b / 100) / 10} KB`;
  return `${b} B`;
}

const span = (evs: Ev[]) => evs[evs.length - 1].t - evs[0].t;

function principal(e: LogEvent, order: ("user" | "session" | "apiKey")[]): Entity | undefined {
  for (const kind of order) {
    const value = kind === "user" ? e.user : kind === "session" ? e.sessionId : e.apiKey;
    if (value) return { kind, value };
  }
  return undefined;
}

function ruleR1(all: Ev[]): RawHit[] {
  const failed = all.filter((x) => x.e.method === "POST" && x.e.path === "/login" && x.e.status === 401);
  const hits: RawHit[] = [];
  for (const [ip, list] of groupBy(failed, (x) => x.e.ip)) {
    const fires = (w: Ev[]) => w.length >= THRESHOLDS.R1_FAILS && distinct(w, (e) => e.user) >= THRESHOLDS.R1_USERS;
    for (const evs of clusters(list, WINDOWS.R1, fires)) {
      hits.push({
        rule: "R1_CRED_STUFFING",
        entity: { kind: "ip", value: ip },
        events: evs,
        summary: `${evs.length} failed logins across ${distinct(evs, (e) => e.user)} users from ${ip} in ${fmtDuration(span(evs))}`,
      });
    }
  }
  return hits;
}

function ruleR2(all: Ev[], r1: RawHit[]): RawHit[] {
  const lastByIp = new Map<string, number[]>();
  for (const h of r1) {
    const ip = h.entity.value;
    lastByIp.set(ip, [...(lastByIp.get(ip) ?? []), h.events[h.events.length - 1].t]);
  }
  const hits: RawHit[] = [];
  for (const x of all) {
    const { e } = x;
    if (e.method !== "POST" || e.path !== "/login" || e.status !== 200) continue;
    const lasts = lastByIp.get(e.ip);
    if (!lasts) continue;
    const last = lasts.filter((l) => l <= x.t && x.t - l <= WINDOWS.R2).pop();
    if (last === undefined) continue;
    const who = e.user ?? e.sessionId ?? e.ip;
    hits.push({
      rule: "R2_SUSPICIOUS_LOGIN",
      entity: e.user ? { kind: "user", value: e.user } : e.sessionId ? { kind: "session", value: e.sessionId } : { kind: "ip", value: e.ip },
      events: [x],
      summary: `${who} logged in successfully from ${e.ip}, ${fmtDuration(x.t - last)} after the failed logins`,
    });
  }
  return hits;
}

function ruleR3(all: Ev[]): RawHit[] {
  const exports = all.filter((x) => x.e.method === "GET" && x.e.path.startsWith("/export") && is2xx(x.e.status));
  const hits: RawHit[] = [];
  const keyOf = (x: Ev) => {
    const p = principal(x.e, ["user", "session", "apiKey"]);
    return p ? `${p.kind}\u0000${p.value}` : undefined;
  };
  const sum = (w: Ev[]) => w.reduce((s, x) => s + x.e.bytes, 0);
  for (const [key, list] of groupBy(exports, keyOf)) {
    const [kind, value] = key.split("\u0000") as [Entity["kind"], string];
    const fires = (w: Ev[]) => w.length >= THRESHOLDS.R3_REQUESTS || sum(w) >= THRESHOLDS.R3_BYTES;
    for (const evs of clusters(list, WINDOWS.R3, fires)) {
      hits.push({
        rule: "R3_BULK_EXPORT",
        entity: { kind, value },
        events: evs,
        summary: `${value} exported ${evs.length} files (${fmtBytes(sum(evs))}) in ${fmtDuration(span(evs))}`,
      });
    }
  }
  return hits;
}

function ruleR4(all: Ev[]): RawHit[] {
  const hits: RawHit[] = [];
  for (const [key, list] of groupBy(all, (x) => x.e.apiKey)) {
    const fires = (w: Ev[]) => distinct(w, (e) => e.ip) >= THRESHOLDS.R4_IPS;
    for (const evs of clusters(list, WINDOWS.R4, fires)) {
      hits.push({
        rule: "R4_KEY_ABUSE",
        entity: { kind: "apiKey", value: key },
        events: evs,
        summary: `API key ${key} used from ${distinct(evs, (e) => e.ip)} IPs in ${fmtDuration(span(evs))}`,
      });
    }
  }
  return hits;
}

function ruleR5(all: Ev[]): RawHit[] {
  const admin = all.filter((x) => x.e.path.startsWith("/admin") && is2xx(x.e.status) && x.e.role !== undefined && x.e.role !== "admin");
  // A missing role (e.g. a web-server access log) gives no evidence of escalation, so R5 stays silent.
  const hits: RawHit[] = [];
  const keyOf = (x: Ev) => {
    const p = principal(x.e, ["user", "apiKey"]) ?? { kind: "ip", value: x.e.ip };
    return `${p.kind}\u0000${p.value}`;
  };
  for (const [key, list] of groupBy(admin, keyOf)) {
    const [kind, value] = key.split("\u0000") as [Entity["kind"], string];
    for (const evs of clusters(list, WINDOWS.R5, (w) => w.length >= THRESHOLDS.R5_CALLS)) {
      const role = evs[0].e.role ?? "unknown";
      hits.push({
        rule: "R5_PRIVESC",
        entity: { kind, value },
        events: evs,
        summary: `${value} (role ${role}) made ${evs.length} admin call${evs.length === 1 ? "" : "s"}: ${[...new Set(evs.map((x) => `${x.e.method} ${x.e.path}`))].join(", ")}`,
      });
    }
  }
  return hits;
}

function ruleR6(all: Ev[]): RawHit[] {
  const misses = all.filter((x) => isProbeMiss(x.e));
  const hits: RawHit[] = [];
  for (const [ip, list] of groupBy(misses, (x) => x.e.ip)) {
    const fires = (w: Ev[]) => w.length >= THRESHOLDS.R6_RESPONSES && distinct(w, (e) => e.path) >= THRESHOLDS.R6_PATHS;
    for (const evs of clusters(list, WINDOWS.R6, fires)) {
      hits.push({
        rule: "R6_PATH_SCAN",
        entity: { kind: "ip", value: ip },
        events: evs,
        summary: `${ip} probed ${distinct(evs, (e) => e.path)} paths and got ${evs.length} not-found or forbidden answers in ${fmtDuration(span(evs))}`,
      });
    }
  }
  return hits;
}

function ruleR7(all: Ev[]): RawHit[] {
  const bad = all.filter((x) => injectionKind(x.e.path) !== undefined);
  const hits: RawHit[] = [];
  for (const [ip, list] of groupBy(bad, (x) => x.e.ip)) {
    for (const evs of clusters(list, WINDOWS.R7, (w) => w.length >= THRESHOLDS.R7_REQUESTS)) {
      const kinds = new Set(evs.map((x) => injectionKind(x.e.path)));
      const named = INJECTION.map((x) => x.kind).filter((k) => kinds.has(k));
      hits.push({
        rule: "R7_INJECTION",
        entity: { kind: "ip", value: ip },
        events: evs,
        summary: `${evs.length} injection attempts (${named.join(", ")}) from ${ip} in ${fmtDuration(span(evs))}`,
      });
    }
  }
  return hits;
}

function ruleR8(all: Ev[]): RawHit[] {
  const failed = all.filter((x) => isFailedLogin(x.e) && x.e.user !== undefined);
  const hits: RawHit[] = [];
  for (const [key, list] of groupBy(failed, (x) => `${x.e.user}\u0000${x.e.ip}`)) {
    const [user, ip] = key.split("\u0000");
    for (const evs of clusters(list, WINDOWS.R8, (w) => w.length >= THRESHOLDS.R8_FAILS)) {
      hits.push({
        rule: "R8_BRUTE_FORCE",
        entity: { kind: "user", value: user },
        events: evs,
        summary: `${evs.length} failed logins on ${user} from ${ip} in ${fmtDuration(span(evs))}`,
      });
    }
  }
  return hits;
}

function entityValues(h: RawHit): Set<string> {
  const s = new Set<string>();
  for (const { e } of h.events) {
    s.add(`ip:${e.ip}`);
    if (e.user) s.add(`user:${e.user}`);
    if (e.apiKey) s.add(`apiKey:${e.apiKey}`);
    if (e.sessionId) s.add(`session:${e.sessionId}`);
  }
  return s;
}

function linked(a: RawHit, b: RawHit, va: Set<string>, vb: Set<string>): boolean {
  const aFirst = a.events[0].t, aLast = a.events[a.events.length - 1].t;
  const bFirst = b.events[0].t, bLast = b.events[b.events.length - 1].t;
  if (bFirst - aLast > WINDOWS.LINK || aFirst - bLast > WINDOWS.LINK) return false;
  for (const v of va) if (vb.has(v)) return true;
  return false;
}

const sortedUnique = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();

function correlate(hits: RawHit[], scenario: ScenarioId): AttackChain[] {
  const n = hits.length;
  const parent = hits.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const vals = hits.map(entityValues);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (linked(hits[i], hits[j], vals[i], vals[j])) parent[find(i)] = find(j);

  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  }
  const comps = [...groups.values()].filter((g) => g.length >= 2).sort((a, b) => a[0] - b[0]); // hits are pre-sorted

  return comps.map((idx, c) => {
    const members = idx.map((i) => hits[i]).slice(0, MAX_STEPS);
    const steps: ChainStep[] = members.map((h, k) => ({
      index: k + 1,
      rule: h.rule,
      title: STEP_TITLES[h.rule],
      summary: h.summary,
      ts: h.events[0].e.ts,
      eventIds: h.events.map((x) => x.e.id),
    }));
    const evs = members.flatMap((h) => h.events);
    // R1 usernames are attempted victims, not compromised accounts: only list users from other steps.
    const nonR1 = members.filter((h) => h.rule !== "R1_CRED_STUFFING").flatMap((h) => h.events);
    const firsts = members.map((h) => h.events[0]);
    const lasts = members.map((h) => h.events[h.events.length - 1]);
    return {
      id: `chain-${c + 1}`,
      scenario,
      steps,
      entities: {
        ips: sortedUnique(evs.map((x) => x.e.ip)),
        users: sortedUnique(nonR1.map((x) => x.e.user)),
        apiKeys: sortedUnique(evs.map((x) => x.e.apiKey)),
      },
      startTs: firsts.reduce((a, b) => (b.t < a.t ? b : a)).e.ts,
      endTs: lasts.reduce((a, b) => (b.t > a.t ? b : a)).e.ts,
    };
  });
}

const round1 = (x: number) => Math.round(x * 10) / 10;

function run(events: LogEvent[], scenario: ScenarioId) {
  const all: Ev[] = events
    .map((e) => ({ e, t: Date.parse(e.ts) }))
    .filter((x) => !Number.isNaN(x.t))
    .sort((a, b) => a.t - b.t || (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0));

  const r1 = ruleR1(all);
  const raw = [
    ...r1,
    ...ruleR2(all, r1),
    ...ruleR3(all),
    ...ruleR4(all),
    ...ruleR5(all),
    ...ruleR6(all),
    ...ruleR7(all),
    ...ruleR8(all),
  ];
  raw.sort(
    (a, b) =>
      a.events[0].t - b.events[0].t ||
      (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0) ||
      (a.entity.value < b.entity.value ? -1 : a.entity.value > b.entity.value ? 1 : 0),
  );
  const ids = raw.map((_, i) => `hit-${i + 1}`);
  const hits: RuleHit[] = raw.map((h, i) => ({
    id: ids[i],
    rule: h.rule,
    entity: h.entity,
    firstTs: h.events[0].e.ts,
    lastTs: h.events[h.events.length - 1].e.ts,
    eventIds: h.events.map((x) => x.e.id),
    summary: h.summary,
  }));
  const chains = correlate(raw, scenario);

  const flagged = new Set(hits.flatMap((h) => h.eventIds)).size;
  const rawCount = events.length;
  const dropped = rawCount - flagged;
  return {
    stats: {
      raw: rawCount,
      flagged,
      dropped,
      droppedPct: rawCount === 0 ? 0 : round1((dropped / rawCount) * 100),
      chains: chains.length,
      stage1Ms: 0,
    },
    hits,
    chains,
  };
}

export const detect: DetectFn = (events, scenario) => {
  const t0 = performance.now();
  const out = run(events, scenario);
  out.stats.stage1Ms = Math.round((performance.now() - t0) * 100) / 100;
  return out;
};
