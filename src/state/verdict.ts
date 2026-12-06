// Round 3.1: everything the main view says and charts, derived from state (D1: every number computed).
import type { AiAssessment, AnalyzeResponse, AttackChain, AutoDecision, LogEvent, RuleHit } from "@/types";
import type { Block, IncidentState } from "./useIncident";
import { decide, describeChain, describeWatch, POLICY, watchHits, type ChainWords, type WatchWords } from "./source";

export interface CardModel {
  chain: AttackChain;
  assessment?: AiAssessment;
  tier: AutoDecision;
  block?: Block;
  text: ChainWords;
}
export interface WatchModel { hit: RuleHit; text: WatchWords }

const n = (x: number) => x.toLocaleString("en-US");

export function cardsFor(s: IncidentState): CardModel[] {
  const r = s.response;
  if (!r) return [];
  return r.chains
    .map((chain) => {
      const assessment = r.assessments.find((a) => a.chainId === chain.id);
      return { chain, assessment, tier: decide(assessment), block: s.blocks[chain.id], text: describeChain(chain, assessment) };
    })
    .sort((a, b) => (b.assessment?.riskScore ?? 0) - (a.assessment?.riskScore ?? 0));
}

export function watchFor(s: IncidentState): WatchModel[] {
  const r = s.response;
  if (!r) return [];
  return watchHits(r.hits, r.chains).map((hit) => ({ hit, text: describeWatch(hit) }));
}

export interface Counts { blocked: number; needOk: number; watching: number }
export function countsFor(cards: CardModel[], watch: WatchModel[]): Counts {
  return {
    blocked: cards.filter((c) => c.block).length,
    needOk: cards.filter((c) => !c.block && c.tier !== "watch").length,
    watching: cards.filter((c) => !c.block && c.tier === "watch").length + watch.length,
  };
}

export interface Status { tone: "safe" | "warn" | "danger"; title: string; line: string }

/** Title at most four words, one short line under it. */
export function statusFor(cards: CardModel[], c: Counts): Status {
  const need = (k: number) => `${n(k)} need${k === 1 ? "s" : ""} your OK`;
  if (!cards.length) return { tone: "safe", title: "All clear", line: c.watching ? `Watching ${n(c.watching)} small thing${c.watching === 1 ? "" : "s"}` : "Nothing needs you" };
  const serious = cards.some((x) => !x.block && x.tier === "auto-block");
  if (c.blocked) {
    return {
      tone: c.needOk ? (serious ? "danger" : "warn") : "safe",
      title: `${n(c.blocked)} attack${c.blocked === 1 ? "" : "s"} blocked`,
      line: c.needOk ? `${n(c.needOk)} more need${c.needOk === 1 ? "s" : ""} your OK` : "Nothing else needs you",
    };
  }
  if (c.needOk) return { tone: serious ? "danger" : "warn", title: need(c.needOk), line: "Press Block to stop them" };
  return { tone: "safe", title: "Nothing urgent", line: `Watching ${n(c.watching)} thing${c.watching === 1 ? "" : "s"}` };
}

/** One email line only when it matters (something was blocked automatically). */
export function emailFor(r: AnalyzeResponse, cards: CardModel[]): string | null {
  if (!cards.some((c) => c.block?.by === "auto")) return null;
  const a = r.alert;
  if (a?.status === "sent") return a.to ? `Alert emailed to ${a.to}` : "Alert emailed";
  if (!r.unlocked) return "Sign in to get email alerts";
  return a?.reason ?? null;
}

export function riskWord(score: number): "High" | "Medium" | "Low" {
  return score >= POLICY.AUTO_BLOCK_AT ? "High" : score >= POLICY.APPROVE_AT ? "Medium" : "Low";
}

/** Flagged events per time bucket across the log's own time range. */
export function timelineFor(events: LogEvent[], hits: RuleHit[], buckets = 24): { counts: number[]; start: number; end: number; peak: number } {
  if (!events.length) return { counts: [], start: 0, end: 0, peak: -1 };
  let start = Infinity, end = -Infinity;
  for (const e of events) { const t = Date.parse(e.ts); if (t < start) start = t; if (t > end) end = t; }
  const span = Math.max(1, end - start);
  const counts = new Array<number>(buckets).fill(0);
  const flagged = new Set(hits.flatMap((h) => h.eventIds));
  for (const e of events) {
    if (!flagged.has(e.id)) continue;
    const i = Math.min(buckets - 1, Math.floor(((Date.parse(e.ts) - start) / span) * buckets));
    counts[i]++;
  }
  let peak = -1, max = 0;
  counts.forEach((v, i) => { if (v > max) { max = v; peak = i; } });
  return { counts, start, end, peak };
}
