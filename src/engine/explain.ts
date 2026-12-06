// H4 "Why flagged": observed evidence vs rule threshold for one chain step.
// Pure. Numbers come from the step's own events and from THRESHOLDS / WINDOWS in detect.ts.
import type { AttackChain, ChainStep, LogEvent, RuleHit, RuleId } from "@/types";
import { THRESHOLDS, WINDOWS, injectionKind, isFailedLogin, isProbeMiss } from "./detect";

const SEC = 1000;
const MIN = 60 * SEC;
const MB = 1_000_000;

/** One plain sentence per rule (DETECTION §2), built from the same constants detect uses. */
export const RULE_CONDITION: Record<RuleId, string> = {
  R1_CRED_STUFFING: `At least ${THRESHOLDS.R1_FAILS} failed logins from one IP within ${WINDOWS.R1 / SEC} s, across at least ${THRESHOLDS.R1_USERS} different users.`,
  R2_SUSPICIOUS_LOGIN: `A successful login from an IP that ran credential stuffing no more than ${WINDOWS.R2 / MIN} min earlier.`,
  R3_BULK_EXPORT: `One user, session or key downloads from /export within ${WINDOWS.R3 / MIN} min: at least ${THRESHOLDS.R3_REQUESTS} requests or at least ${THRESHOLDS.R3_BYTES / MB} MB.`,
  R4_KEY_ABUSE: `One API key used from at least ${THRESHOLDS.R4_IPS} different IPs within ${WINDOWS.R4 / MIN} min.`,
  R5_PRIVESC: `A successful /admin call by a user or key whose known role is not admin.`,
  R6_PATH_SCAN: `At least ${THRESHOLDS.R6_RESPONSES} not-found or forbidden answers (404 or 403) to one IP on at least ${THRESHOLDS.R6_PATHS} different paths within ${WINDOWS.R6 / SEC} s.`,
  R7_INJECTION: `At least ${THRESHOLDS.R7_REQUESTS} requests from one IP within ${WINDOWS.R7 / MIN} min whose address carries SQL injection, path traversal or script injection.`,
  R8_BRUTE_FORCE: `At least ${THRESHOLDS.R8_FAILS} failed logins on one account from one IP within ${WINDOWS.R8 / MIN} min.`,
};

type Row = { label: string; observed: number; threshold: number; unit: string; op: ">=" | "<="; met: boolean };

const round1 = (x: number) => Math.round(x * 10) / 10;

function row(label: string, observed: number, threshold: number, unit: string, op: ">=" | "<="): Row {
  return { label, observed, threshold, unit, op, met: op === ">=" ? observed >= threshold : observed <= threshold };
}

const tsOf = (e: LogEvent) => Date.parse(e.ts);

function spanMs(evs: LogEvent[]): number {
  if (evs.length === 0) return 0;
  const ts = evs.map(tsOf);
  return Math.max(...ts) - Math.min(...ts);
}

export function explainStep(step: ChainStep, events: LogEvent[]): Row[] {
  const ids = new Set(step.eventIds);
  const evs = events.filter((e) => ids.has(e.id));
  const distinct = (f: (e: LogEvent) => string | undefined) =>
    new Set(evs.map(f).filter((v): v is string => !!v)).size;

  switch (step.rule) {
    case "R1_CRED_STUFFING":
      return [
        row("Failed logins", evs.length, THRESHOLDS.R1_FAILS, "logins", ">="),
        row("Distinct users", distinct((e) => e.user), THRESHOLDS.R1_USERS, "users", ">="),
        row("Time window", Math.round(spanMs(evs) / SEC), WINDOWS.R1 / SEC, "s", "<="),
      ];
    case "R2_SUSPICIOUS_LOGIN": {
      const login = evs[0];
      let gap = Number.POSITIVE_INFINITY;
      if (login) {
        const t = tsOf(login);
        const lastFail = events
          .filter((e) => e.ip === login.ip && e.method === "POST" && e.path === "/login" && e.status === 401)
          .map(tsOf)
          .filter((x) => x <= t)
          .reduce((a, b) => Math.max(a, b), Number.NEGATIVE_INFINITY);
        if (Number.isFinite(lastFail)) gap = t - lastFail;
      }
      const observed = Number.isFinite(gap) ? round1(gap / MIN) : 0;
      return [{ ...row("Minutes after the IP's last failed login", observed, WINDOWS.R2 / MIN, "min", "<="), met: Number.isFinite(gap) && gap <= WINDOWS.R2 }];
    }
    case "R3_BULK_EXPORT":
      return [
        row("Export requests", evs.length, THRESHOLDS.R3_REQUESTS, "requests", ">="),
        row("Data exported", round1(evs.reduce((s, e) => s + e.bytes, 0) / MB), THRESHOLDS.R3_BYTES / MB, "MB", ">="),
      ];
    case "R4_KEY_ABUSE":
      return [
        row("Distinct IPs for one key", distinct((e) => e.ip), THRESHOLDS.R4_IPS, "IPs", ">="),
        row("Time window", round1(spanMs(evs) / MIN), WINDOWS.R4 / MIN, "min", "<="),
      ];
    case "R5_PRIVESC": {
      const calls = evs.filter((e) => e.path.startsWith("/admin") && e.status >= 200 && e.status < 300 && e.role !== undefined && e.role !== "admin");
      return [row("Admin calls by a non-admin role", calls.length, THRESHOLDS.R5_CALLS, "calls", ">=")];
    }
    case "R6_PATH_SCAN": {
      const misses = evs.filter(isProbeMiss);
      return [
        row("Not-found or forbidden answers", misses.length, THRESHOLDS.R6_RESPONSES, "answers", ">="),
        row("Distinct paths probed", new Set(misses.map((e) => e.path)).size, THRESHOLDS.R6_PATHS, "paths", ">="),
        row("Time window", Math.round(spanMs(misses) / SEC), WINDOWS.R6 / SEC, "s", "<="),
      ];
    }
    case "R7_INJECTION": {
      const bad = evs.filter((e) => injectionKind(e.path) !== undefined);
      return [
        row("Requests carrying injection", bad.length, THRESHOLDS.R7_REQUESTS, "requests", ">="),
        row("Time window", round1(spanMs(bad) / MIN), WINDOWS.R7 / MIN, "min", "<="),
      ];
    }
    case "R8_BRUTE_FORCE": {
      const fails = evs.filter(isFailedLogin);
      return [
        row("Failed logins on one account", fails.length, THRESHOLDS.R8_FAILS, "logins", ">="),
        row("Time window", round1(spanMs(fails) / MIN), WINDOWS.R8 / MIN, "min", "<="),
      ];
    }
  }
}

/** Round 3 "Watching": hits that are not a step of any chain. These never reach the AI. */
export function watchHits(hits: RuleHit[], chains: AttackChain[]): RuleHit[] {
  const inChain = new Set<string>();
  for (const c of chains) for (const s of c.steps) inChain.add(`${s.rule}\u0000${s.ts}\u0000${s.eventIds.join(",")}`);
  return hits.filter((h) => !inChain.has(`${h.rule}\u0000${h.firstTs}\u0000${h.eventIds.join(",")}`));
}
