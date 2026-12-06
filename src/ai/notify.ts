// respond: Round 3 admin alert over Resend REST (fetch, no SDK). Server only. Never throws.
// RESEND_API_KEY, ALERT_EMAIL_TO and ALERT_EMAIL_FROM are read on the server only and are never
// logged or returned: the result carries a masked address and a plain reason, nothing else.
import type { AiAssessment, AlertStatus, AttackChain, RuleHit, Stage1Stats } from "@/types";
import { buildAlertEmail } from "@/respond/alertEmail";

export const RESEND_URL = "https://api.resend.com/emails";
export const DEFAULT_FROM = "Signal in the Noise <onboarding@resend.dev>";
export const MAIL_TIMEOUT_MS = 3000;
export const IDEMPOTENCY_WINDOW_MS = 5 * 60_000;

export type MailMessage = { from: string; to: string; subject: string; html: string; text: string; idempotencyKey: string };
/** Sends one message; resolves on success, throws on failure. Injected for tests. */
export type MailSender = (msg: MailMessage, apiKey: string) => Promise<void>;

class MailError extends Error {
  constructor(readonly code: number) { super(`email service answered ${code}`); }
}
class MailTimeout extends Error {}

/** Default sender: one POST to Resend, 3 s timeout, no retries. */
export const resendSender: MailSender = async (msg, apiKey) => {
  const { from, to, subject, html, text, idempotencyKey } = msg;
  const r = await fetch(RESEND_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}`, "idempotency-key": idempotencyKey },
    body: JSON.stringify({ from, to, subject, html, text }),
    signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
  });
  if (!r.ok) throw new MailError(r.status);
};

// null = default (Resend). Tests and the route tests inject their own sender.
let sender: MailSender | null = null;
export function setMailSender(fn: MailSender | null) { sender = fn; }

function secret(name: "RESEND_API_KEY" | "ALERT_EMAIL_TO" | "ALERT_EMAIL_FROM"): string | undefined {
  const v = typeof process !== "undefined" ? process.env?.[name] : undefined;
  return v && v.trim() ? v.trim() : undefined;
}

const isAddress = (a: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(a);

/** "admin@example.test" -> "a***@example.test". Never returns the local part. */
export function maskAddress(a: string): string {
  const at = a.indexOf("@");
  return at < 1 ? "***" : `${a[0]}***${a.slice(at)}`;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new MailTimeout()), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** A plain reason that never echoes the error text (it could hold the address or the key). */
function failReason(e: unknown): string {
  if (e instanceof MailTimeout || (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")))
    return "The email service did not answer in time.";
  if (e instanceof MailError) return `The email service refused the message (${e.code}).`;
  return "The email service could not be reached.";
}

const skipped = (reason: string): AlertStatus => ({ status: "skipped", reason });

export async function notifyAdmin(input: {
  chains: AttackChain[];
  assessments: AiAssessment[];
  stats: Stage1Stats;
  hits: RuleHit[];
  unlocked: boolean;
  autoProtect: boolean;
  /** Owner pressed "Send test email": send now, even with nothing auto-blocked, and never dedupe. */
  test?: boolean;
}): Promise<AlertStatus> {
  try {
    if (!input.unlocked) return skipped("Email alerts need the owner password.");
    if (!input.autoProtect && !input.test) return skipped("Auto-protect is off, so no email was sent.");
    const email = buildAlertEmail(input);
    if (!email) return skipped(input.test ? "There is no incident to report." : "Nothing was blocked, so no email was needed.");
    const apiKey = secret("RESEND_API_KEY");
    const to = secret("ALERT_EMAIL_TO");
    if (!apiKey || !to || !isAddress(to)) return skipped("Email alerts are not set up on this server.");

    const masked = maskAddress(to);
    const msg: MailMessage = {
      from: secret("ALERT_EMAIL_FROM") ?? DEFAULT_FROM,
      to,
      subject: email.subject,
      html: email.html,
      text: email.text,
      idempotencyKey: input.test ? `${email.signature}-test-${Date.now()}` : `${email.signature}-${Math.floor(Date.now() / IDEMPOTENCY_WINDOW_MS)}`,
    };
    try {
      await withTimeout((sender ?? resendSender)(msg, apiKey), MAIL_TIMEOUT_MS);
      return { status: "sent", to: masked };
    } catch (e) {
      return { status: "failed", to: masked, reason: failReason(e) };
    }
  } catch {
    return { status: "failed", reason: "The alert email could not be prepared." };
  }
}
