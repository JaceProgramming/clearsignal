// Data source for the dashboard. One switch: USE_MOCKS (D: ui builds on mocks until sync 1).
// Every cross-lane function is called through here, with the typed mock as a fallback
// while a lane's export is still a stub (empty result).
import type { ChainStep, AnalyzeRequest, AnalyzeResponse, AttackChain, AuditEntry, AiAssessment, LogEvent, RemediationPlan, ScenarioId, Stage1Stats } from "@/types";
import { loadScenario } from "@/data/scenarios";
import { parseUpload, toAccessLog } from "@/data/parse";
import { explainStep, RULE_CONDITION } from "@/engine/explain";
import { buildBrief } from "@/respond/brief";
import { pivotStream } from "@/respond/pivot";
import { economics } from "@/respond/economics";
import { detect } from "@/engine/detect";
import { buildPlan } from "@/respond/plan";
import { buildReport } from "@/respond/report";
import { attackerStream } from "@/respond/attackerStream";
import { mockAttackerStream, mockDataset } from "@/mocks/data";
import { fallbackReport } from "./report";

export const USE_MOCKS = false;

type Bundled = Exclude<ScenarioId, "upload">;

export function getEvents(s: Bundled): LogEvent[] {
  if (!USE_MOCKS) {
    const ev = loadScenario(s);
    if (ev.length) return ev;
  }
  return mockDataset(s).events;
}

export { parseUpload };

/** D17: time the pure detect in the browser; this is the displayed Stage 1 figure. */
export function measureStage1(events: LogEvent[], scenario: ScenarioId): number {
  const t = performance.now();
  detect(events, scenario);
  return performance.now() - t;
}

export async function analyze(scenario: ScenarioId, events: LogEvent[]): Promise<AnalyzeResponse> {
  if (USE_MOCKS && scenario !== "upload") return mockDataset(scenario).response;
  const body: AnalyzeRequest = { scenario, events };
  const res = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`analyze failed: HTTP ${res.status}`);
  return (await res.json()) as AnalyzeResponse;
}

export function plansFor(_scenario: ScenarioId, chains: AttackChain[], events: LogEvent[]): RemediationPlan[] {
  return chains.map((c) => {
    const p = buildPlan(c, events);
    return p.nginxRule ? p : fallbackPlan(c);
  });
}

/** Used only while respond's buildPlan is a stub: derived from the chain's entities. */
function fallbackPlan(c: AttackChain): RemediationPlan {
  const ips = c.entities.ips;
  return {
    chainId: c.id,
    attackerIps: ips,
    nginxRule: [`# Signal in the Noise · ${c.id}`, ...ips.map((ip) => `deny ${ip};`)].join("\n"),
    wafRule: `SecRule REMOTE_ADDR "@ipMatch ${ips.join(",")}" \\\n  "id:900100,phase:1,deny,status:403,msg:'sitn ${c.id}'"`,
    revokeCommands: [
      ...c.entities.users.map((u) => `app-admin sessions revoke --user ${u} --all`),
      ...c.entities.apiKeys.map((k) => `app-admin keys revoke ${k}`),
    ],
  };
}

export function streamFor(chain: AttackChain, startTs: string) {
  const s = attackerStream(chain, startTs);
  return s.length ? s : mockAttackerStream(chain, startTs);
}

export function reportFor(input: { chain: AttackChain; assessment: AiAssessment; plan: RemediationPlan; stats: Stage1Stats; audit: AuditEntry[] }): string {
  return buildReport(input) || fallbackReport(input);
}

// ---------- Round 2 (H4, H6, H8, H9) ----------
export type Evidence = ReturnType<typeof explainStep>;
export function explain(step: ChainStep, events: LogEvent[]): Evidence {
  return explainStep(step, events);
}
export { RULE_CONDITION };

/** H6: scenario A as an Nginx combined access log, built in the browser. */
export function sampleAccessLog(): string {
  return toAccessLog(getEvents("cred-stuffing"));
}

/** H9: plain-text exec summary. */
export function briefFor(input: { chain: AttackChain; assessment: AiAssessment; plan: RemediationPlan; stats: Stage1Stats; audit: AuditEntry[] }): string {
  return buildBrief(input);
}

/** H8: attacker pivot events (empty when the chain has no R1 step). */
export function pivotFor(chain: AttackChain, events: LogEvent[]) {
  return pivotStream(chain, events);
}

/** H8: economics recomputed after a browser re-detect (D1: badge agrees with the funnel). */
export function economicsFor(input: Parameters<typeof economics>[0]) {
  return economics(input);
}

/** H8: re-run the pure Stage 1 in the browser (D17 timing included). */
export function detectLocal(events: LogEvent[], scenario: ScenarioId) {
  const t = performance.now();
  const r = detect(events, scenario);
  return { ...r, stage1Ms: performance.now() - t };
}
