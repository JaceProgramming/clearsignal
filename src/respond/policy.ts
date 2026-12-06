// respond: Round 3 response policy. One risk score -> one action tier.
import type { AiAssessment, AutoDecision } from "@/types";

export const POLICY = { AUTO_BLOCK_AT: 90, APPROVE_AT: 70 } as const;

/** risk >= 90 auto-block, 70..89 needs-approval, below 70 watch. */
export function decide(a: Pick<AiAssessment, "riskScore">): AutoDecision {
  if (a.riskScore >= POLICY.AUTO_BLOCK_AT) return "auto-block";
  if (a.riskScore >= POLICY.APPROVE_AT) return "needs-approval";
  return "watch";
}
