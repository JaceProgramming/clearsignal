// respond: Round 3 admin alert email (pure). STUB (Sync A): final signature, real body by Sync B.
import type { AiAssessment, AttackChain, RuleHit, Stage1Stats } from "@/types";

export type AlertEmail = { subject: string; html: string; text: string; signature: string };

/** null when no chain decides auto-block. */
export function buildAlertEmail(_input: {
  chains: AttackChain[];
  assessments: AiAssessment[];
  stats: Stage1Stats;
  hits: RuleHit[];
}): AlertEmail | null {
  void _input;
  return null;
}
