// Round 3: everything the main view says, derived from state (D1: every number computed).
import type { AiAssessment, AlertStatus, AttackChain, AutoDecision, RuleHit } from "@/types";
import type { Block, IncidentState } from "./useIncident";
import { decide, describeChain, describeWatch, watchHits } from "./source";

export interface CardModel {
  chain: AttackChain;
  assessment?: AiAssessment;
  tier: AutoDecision;
  block?: Block;
  text: { headline: string; story: string[]; nextSteps: string[] };
}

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

export function watchFor(s: IncidentState): { hit: RuleHit; text: { headline: string; detail: string } }[] {
  const r = s.response;
  if (!r) return [];
  return watchHits(r.hits, r.chains).map((hit) => ({ hit, text: describeWatch(hit) }));
}

export interface Verdict { tone: "alert" | "ok"; sentence: string; watching: number }

export function verdictFor(cards: CardModel[], watchCount: number): Verdict {
  const blocked = cards.filter((c) => c.block).length;
  const needOk = cards.filter((c) => !c.block && c.tier !== "watch").length;
  const watching = cards.filter((c) => !c.block && c.tier === "watch").length + watchCount;
  if (!cards.length) return { tone: "ok", sentence: "All clear. Nothing needs you.", watching };
  const parts: string[] = [];
  if (blocked) parts.push(`${n(blocked)} attack${blocked === 1 ? "" : "s"} blocked for you.`);
  if (needOk) parts.push(`${n(needOk)} need${needOk === 1 ? "s" : ""} your OK.`);
  else parts.push(blocked ? "Nothing else needs you." : "Nothing needs you right now.");
  return { tone: needOk ? "alert" : "ok", sentence: parts.join(" "), watching };
}

export function emailLine(alert: AlertStatus | undefined): string {
  if (!alert) return "Email alerts: not set up";
  if (alert.status === "sent") return alert.to ? `Admin emailed (${alert.to})` : "Admin emailed";
  if (alert.status === "failed") return `Email failed${alert.reason ? `: ${alert.reason}` : ""}`;
  return `Email not sent${alert.reason ? `: ${alert.reason}` : ""}`;
}
