// respond: Round 3 plain words for a non-technical owner. No rule ids, no MITRE, no security jargon.
// Every count comes from the chain or hit (D1); names and addresses come from its entities.
import type { AiAssessment, AttackChain, ChainStep, RuleHit, RuleId } from "@/types";

export const RULE_PLAIN: Record<RuleId, string> = {
  R1_CRED_STUFFING: "Many password tries on many accounts",
  R2_SUSPICIOUS_LOGIN: "Sign-in from the attacker's address",
  R3_BULK_EXPORT: "Large data download",
  R4_KEY_ABUSE: "Access key used from unknown places",
  R5_PRIVESC: "Admin rights changed",
  R6_PATH_SCAN: "Website searched for weak spots",
  R7_INJECTION: "Requests built to trick the website",
  R8_BRUTE_FORCE: "Password guessing on one account",
};

const MAX_HEADLINE = 70;
const clamp = (s: string, n = MAX_HEADLINE) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const isInternal = (ip: string) => ip.startsWith("10.");

/** "a", "a and b", "a, b and c". */
export function listOf(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const short = (r: RuleId) => r.split("_")[0];

/** Headline by the set of rules in the chain; first match wins. */
const HEADLINES: { all: string[]; text: string }[] = [
  { all: ["R4", "R5", "R3"], text: "A leaked access key was used to change admin rights and take data" },
  { all: ["R4", "R3"], text: "A leaked access key was used to download your data" },
  { all: ["R4", "R5"], text: "A leaked access key was used to change admin rights" },
  { all: ["R4"], text: "A leaked access key is being used from unknown places" },
  { all: ["R2", "R3"], text: "Someone broke into an account and downloaded your data" },
  { all: ["R1", "R3"], text: "Someone broke into an account and downloaded your data" },
  { all: ["R8", "R3"], text: "Someone broke into an account and downloaded your data" },
  { all: ["R1", "R2"], text: "Someone guessed a password and got into an account" },
  { all: ["R8", "R2"], text: "Someone guessed a password and got into an account" },
  { all: ["R2"], text: "Someone got into an account from a suspicious address" },
  { all: ["R5"], text: "Admin rights were changed unexpectedly" },
  { all: ["R3"], text: "Unusually large data downloads from one account" },
  { all: ["R6", "R7"], text: "Someone scanned your website and tried to break in through it" },
  { all: ["R7"], text: "Someone tried to trick your website into handing over data" },
  { all: ["R6"], text: "Someone searched your website for weak spots" },
  { all: ["R1"], text: "Someone tried many passwords on many accounts" },
  { all: ["R8"], text: "Someone is guessing the password of one account" },
];

/** The address a step came from: the chain IP named in its summary, else the first outside IP. */
function stepIp(step: ChainStep, ips: string[]): string | undefined {
  const named = step.summary.match(/\d{1,3}(?:\.\d{1,3}){3}/g) ?? [];
  return named.find((ip) => ips.includes(ip)) ?? ips[0];
}

function storyLine(chain: AttackChain, step: ChainStep, i: number, ips: string[]): string {
  const n = step.eventIds.length;
  const user = chain.entities.users[0];
  const key = chain.entities.apiKeys[0];
  const ip = stepIp(step, ips);
  const from = ip ? ` (${ip})` : "";
  const repeat = chain.steps.slice(0, i).some((s) => s.rule === step.rule);
  switch (step.rule) {
    case "R1_CRED_STUFFING":
      if (repeat) return `After the block, the attacker came back from a new address${from} and kept guessing passwords.`;
      return `One outside address${from} tried ${plural(n, "wrong password", "wrong passwords")} on several accounts.`;
    case "R2_SUSPICIOUS_LOGIN":
      return `Then someone got into ${user ? `${user}'s account` : "an account"} from that same address.`;
    case "R3_BULK_EXPORT":
      return `Then ${plural(n, "large file", "large files")} of company data ${n === 1 ? "was" : "were"} downloaded${user ? ` from ${user}'s account` : key ? ` with the key ${key}` : ""}.`;
    case "R4_KEY_ABUSE":
      return `${key ? `The access key ${key}` : "An access key"} was used from ${plural(ips.length, "outside address", "different outside addresses")}.`;
    case "R5_PRIVESC":
      return "Then admin rights were changed, giving an account more power than it should have.";
    case "R6_PATH_SCAN":
      return `One outside address${from} asked for ${plural(n, "hidden page", "hidden pages")}, such as admin screens and backup files.`;
    case "R7_INJECTION":
      return `Then it sent ${plural(n, "request", "requests")} built to trick the website into handing over data or files.`;
    case "R8_BRUTE_FORCE":
      return `Someone made ${plural(n, "wrong password try", "wrong password tries")} on ${user ? `${user}'s account` : "one account"}.`;
  }
}

export function describeChain(
  chain: AttackChain,
  assessment?: AiAssessment,
): { headline: string; story: string[]; nextSteps: string[] } {
  void assessment; // the words come from the chain; the AI text stays in the technical details
  const rules = new Set(chain.steps.map((s) => short(s.rule)));
  const has = (r: string) => rules.has(r);
  const ips = chain.entities.ips.filter((ip) => !isInternal(ip));
  const { users, apiKeys } = chain.entities;

  const headline = clamp(
    HEADLINES.find((h) => h.all.every(has))?.text ?? (chain.steps[0] ? RULE_PLAIN[chain.steps[0].rule] : "Suspicious activity"),
  );
  const story = chain.steps.map((s, i) => storyLine(chain, s, i, ips));

  const next: string[] = [];
  if (ips.length) next.push(`Make sure ${listOf(ips)} ${ips.length === 1 ? "is" : "are"} blocked.`);
  if (users.length) next.push(`Reset the password for ${listOf(users)} and sign ${users.length === 1 ? "that account" : "those accounts"} out everywhere.`);
  if (apiKeys.length) next.push(`Turn off the access key ${listOf(apiKeys)} and issue a new one.`);
  if (has("R5")) next.push("Check who has admin rights and remove anyone you do not recognise.");
  if (has("R3")) next.push("Treat the downloaded files as leaked and check whether you must tell customers.");
  if (has("R6") || has("R7")) next.push("Ask whoever runs your website to install the latest updates.");
  if ((has("R1") || has("R8")) && !has("R2")) next.push("Turn on two-step sign-in for staff accounts.");
  if (next.length < 2) next.push("Ask your IT contact to look over the technical details.");

  return { headline, story, nextSteps: next.slice(0, 4) };
}

const WATCH: Record<RuleId, { headline: (v: string) => string; one: string; many: string }> = {
  R1_CRED_STUFFING: { headline: (v) => `Many password tries from ${v}`, one: "wrong password try", many: "wrong password tries" },
  R2_SUSPICIOUS_LOGIN: { headline: (v) => `Unusual sign-in for ${v}`, one: "unusual sign-in", many: "unusual sign-ins" },
  R3_BULK_EXPORT: { headline: (v) => `Large data download by ${v}`, one: "large download", many: "large downloads" },
  R4_KEY_ABUSE: { headline: (v) => `Access key ${v} used from several places`, one: "use of the key", many: "uses of the key" },
  R5_PRIVESC: { headline: (v) => `Admin rights changed by ${v}`, one: "admin change", many: "admin changes" },
  R6_PATH_SCAN: { headline: (v) => `Someone searched your website from ${v}`, one: "request for a hidden page", many: "requests for hidden pages" },
  R7_INJECTION: { headline: (v) => `Odd requests to your website from ${v}`, one: "suspicious request", many: "suspicious requests" },
  R8_BRUTE_FORCE: { headline: (v) => `Someone is guessing the password for ${v}`, one: "wrong password try", many: "wrong password tries" },
};

/** A hit that is in no chain: watched only, never sent to the AI. */
export function describeWatch(hit: RuleHit): { headline: string; detail: string } {
  const w = WATCH[hit.rule];
  const n = hit.eventIds.length;
  return {
    headline: clamp(w.headline(hit.entity.value)),
    detail: `${plural(n, w.one, w.many)}, and nothing else followed. We are watching it; nothing to do right now.`,
  };
}
