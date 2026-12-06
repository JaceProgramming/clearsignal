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
import { localChainTitle, localDescribeChain, localDescribeWatch, localWatchTitle } from "./plain";
import { POLICY } from "@/respond/policy";
export { POLICY };
import { decide as policyDecide } from "@/respond/policy";
import { describeChain as plainChain, describeWatch as plainWatch } from "@/respond/plain";
import { watchHits as engineWatchHits } from "@/engine/explain";
import type { AutoDecision, RuleHit } from "@/types";

export const USE_MOCKS = false;

type Bundled = Exclude<ScenarioId, "upload">;

/** Round 3: the one bundled sample behind "Check my logs". Flips to 'mixed' once the dataset lands. */
export const SAMPLE: Bundled = "mixed";
/** "Try a quiet day". */
export const QUIET: Bundled = "normal";

export function getEvents(s: Bundled): LogEvent[] {
  if (!USE_MOCKS) {
    try {
      const ev = loadScenario(s);
      if (ev?.length) return ev;
    } catch { /* dataset not there yet: fall through to the mock */ }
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

export interface AnalyzeOpts { pass?: string; autoProtect?: boolean }

export async function analyze(scenario: ScenarioId, events: LogEvent[], opts: AnalyzeOpts = {}): Promise<AnalyzeResponse> {
  if (USE_MOCKS && scenario !== "upload") return mockDataset(scenario).response;
  const body: AnalyzeRequest = { scenario, events };
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.pass) headers["x-owner-pass"] = opts.pass;
  if (opts.autoProtect === false) headers["x-auto-protect"] = "off";
  const res = await fetch("/api/analyze", { method: "POST", headers, body: JSON.stringify(body) });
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

/** H6: the bundled sample as an Nginx combined access log, built in the browser. */
export function sampleAccessLog(): string {
  return toAccessLog(getEvents(SAMPLE));
}

// ---------- Round 3: owner gate, policy, plain words ----------
/** Password check without a run: empty events, the server answers `unlocked`. */
export async function checkOwner(pass: string): Promise<boolean> {
  const res = await analyze("upload", [], { pass });
  return res.unlocked === true;
}

/** No assessment counts as watch (risk 0). */
export function decide(a: Pick<AiAssessment, "riskScore"> | undefined): AutoDecision {
  return policyDecide(a ?? { riskScore: 0 });
}

export interface ChainWords { title: string; headline: string; story: string[]; nextSteps: string[] }
export interface WatchWords { title: string; headline: string; detail: string }

export function describeChain(chain: AttackChain, assessment?: AiAssessment): ChainWords {
  const d: Partial<ChainWords> = plainChain(chain, assessment);
  const base = d.headline ? (d as Omit<ChainWords, "title">) : localDescribeChain(chain, assessment);
  return { ...base, title: d.title || localChainTitle(chain) };
}

export function describeWatch(hit: RuleHit): WatchWords {
  const d: Partial<WatchWords> = plainWatch(hit);
  const base = d.headline ? (d as Omit<WatchWords, "title">) : localDescribeWatch(hit);
  return { ...base, title: d.title || localWatchTitle(hit) };
}

export function watchHits(hits: RuleHit[], chains: AttackChain[]): RuleHit[] {
  return engineWatchHits(hits, chains);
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
