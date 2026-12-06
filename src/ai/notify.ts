// respond: Round 3 admin alert over Resend REST. Server only. Never throws. STUB (Sync A).
import type { AiAssessment, AlertStatus, AttackChain, RuleHit, Stage1Stats } from "@/types";

export type MailMessage = { from: string; to: string; subject: string; html: string; text: string; idempotencyKey: string };
/** Sends one message; resolves on success, throws on failure. Injected for tests. */
export type MailSender = (msg: MailMessage, apiKey: string) => Promise<void>;

let sender: MailSender | null = null;
export function setMailSender(fn: MailSender | null) { sender = fn; }

export async function notifyAdmin(_input: {
  chains: AttackChain[];
  assessments: AiAssessment[];
  stats: Stage1Stats;
  hits: RuleHit[];
  unlocked: boolean;
  autoProtect: boolean;
}): Promise<AlertStatus> {
  void sender; void _input;
  return { status: "skipped", reason: "Email alerts are not set up yet." };
}
