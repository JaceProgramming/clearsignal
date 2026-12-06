// respond: Round 3 plain words for a non-technical owner. STUB (Sync A): final signatures, real text by Sync B.
import type { AiAssessment, AttackChain, RuleHit, RuleId } from "@/types";

export const RULE_PLAIN: Record<RuleId, string> = {
  R1_CRED_STUFFING: "Many password tries",
  R2_SUSPICIOUS_LOGIN: "Break-in to an account",
  R3_BULK_EXPORT: "Large data download",
  R4_KEY_ABUSE: "Leaked access key in use",
  R5_PRIVESC: "Admin rights changed",
  R6_PATH_SCAN: "Someone probing the site",
  R7_INJECTION: "Attempts to trick the website",
  R8_BRUTE_FORCE: "Password guessing on one account",
};

export function describeChain(
  chain: AttackChain,
  _assessment?: AiAssessment,
): { headline: string; story: string[]; nextSteps: string[] } {
  void _assessment;
  return {
    headline: chain.steps.map((s) => RULE_PLAIN[s.rule]).join(", then ").slice(0, 70),
    story: chain.steps.map((s) => `${RULE_PLAIN[s.rule]}.`),
    nextSteps: ["Keep the attacker address blocked.", "Check the details with your IT contact."],
  };
}

export function describeWatch(hit: RuleHit): { headline: string; detail: string } {
  return { headline: RULE_PLAIN[hit.rule], detail: "We are keeping an eye on this. Nothing to do right now." };
}
