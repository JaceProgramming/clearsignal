// Local fallbacks for respond's plain.ts: source.ts uses them only when the real export returns empty text.
import type { AiAssessment, AttackChain, RuleHit, RuleId } from "@/types";

const n = (x: number) => x.toLocaleString("en-US");
const plural = (x: number, one: string, many = one + "s") => `${n(x)} ${x === 1 ? one : many}`;

export const LOCAL_RULE_PLAIN: Record<RuleId, string> = {
  R1_CRED_STUFFING: "Password guessing on many accounts",
  R2_SUSPICIOUS_LOGIN: "Break-in to an account",
  R3_BULK_EXPORT: "Large data download",
  R4_KEY_ABUSE: "Stolen access key",
  R5_PRIVESC: "Admin rights taken",
  R6_PATH_SCAN: "Site scan",
  R7_INJECTION: "Attempts to trick your site",
  R8_BRUTE_FORCE: "Password guessing on one account",
};

function storyLine(rule: RuleId, count: number, c: AttackChain): string {
  const ip = c.entities.ips[0] ?? "an unknown address";
  const user = c.entities.users[0];
  const key = c.entities.apiKeys[0];
  switch (rule) {
    case "R1_CRED_STUFFING": return `Someone at ${ip} tried ${plural(count, "password")} on many different accounts.`;
    case "R2_SUSPICIOUS_LOGIN": return `One of those guesses worked: they signed in${user ? ` as ${user}` : ""}.`;
    case "R3_BULK_EXPORT": return `They then downloaded ${plural(count, "file")} of data${user ? ` using ${user}'s account` : ""}.`;
    case "R4_KEY_ABUSE": return `The access key ${key ?? ""} was used from ${plural(c.entities.ips.length, "address", "addresses")} that it never used before.`;
    case "R5_PRIVESC": return `With that key they made ${plural(count, "change")} that only an admin should make.`;
    case "R6_PATH_SCAN": return `Someone at ${ip} checked ${plural(count, "hidden page")} on your site, looking for a weak spot.`;
    case "R7_INJECTION": return `They then sent ${plural(count, "request")} designed to trick your site into leaking data.`;
    case "R8_BRUTE_FORCE": return `Someone guessed the password${user ? ` for ${user}` : ""} ${plural(count, "time")} without getting in.`;
  }
}

export function localDescribeChain(c: AttackChain, a?: AiAssessment): { headline: string; story: string[]; nextSteps: string[] } {
  void a;
  const rules = new Set(c.steps.map((s) => s.rule));
  let headline = "Suspicious activity on your site";
  if (rules.has("R3_BULK_EXPORT") && (rules.has("R1_CRED_STUFFING") || rules.has("R2_SUSPICIOUS_LOGIN"))) headline = "Someone broke into an account and downloaded customer data";
  else if (rules.has("R4_KEY_ABUSE") && rules.has("R5_PRIVESC")) headline = rules.has("R3_BULK_EXPORT") ? "A stolen key was used to take admin rights and download data" : "A stolen key was used to take admin rights";
  else if (rules.has("R6_PATH_SCAN") || rules.has("R7_INJECTION")) headline = "Someone scanned your site and tried to break in through it";

  const story = c.steps.map((s) => storyLine(s.rule, s.eventIds.length, c));
  const nextSteps: string[] = [];
  for (const u of c.entities.users) nextSteps.push(`Reset the password for ${u} and sign them out everywhere.`);
  for (const k of c.entities.apiKeys) nextSteps.push(`Turn off the access key ${k} and give the app a new one.`);
  if (rules.has("R3_BULK_EXPORT")) nextSteps.push("Treat the downloaded files as leaked and check who you must tell.");
  if (rules.has("R7_INJECTION")) nextSteps.push("Ask whoever built your site to check the pages that were attacked.");
  if (c.entities.ips.length) nextSteps.push(`Ask your hosting provider to keep ${c.entities.ips.join(", ")} blocked for good.`);
  return { headline, story, nextSteps: nextSteps.slice(0, 4) };
}

export function localDescribeWatch(h: RuleHit): { headline: string; detail: string } {
  const count = h.eventIds.length;
  const who = h.entity.value;
  const headline = LOCAL_RULE_PLAIN[h.rule];
  const detail = h.rule === "R8_BRUTE_FORCE"
    ? `${plural(count, "wrong password")} for ${who}, no way in so far. Nothing else happened, so we are only watching.`
    : `${plural(count, "request")} linked to ${who}. Nothing else happened, so we are only watching.`;
  return { headline, detail };
}

/** Round 3.1: short titles (at most 32 characters) until respond's describeChain/describeWatch return `title`. */
const TITLE_BY_SEQ: Record<string, string> = {
  "R1>R2>R3": "Account break-in and data theft",
  "R4>R5>R3": "Leaked key misused",
  "R6>R7": "Website scan and break-in attempt",
};
export function localChainTitle(c: AttackChain): string {
  const seq = c.steps.map((s) => s.rule.slice(0, 2)).join(">");
  if (TITLE_BY_SEQ[seq]) return TITLE_BY_SEQ[seq];
  const rules = new Set(c.steps.map((s) => s.rule));
  if (rules.has("R2_SUSPICIOUS_LOGIN") || rules.has("R1_CRED_STUFFING")) return rules.has("R3_BULK_EXPORT") ? TITLE_BY_SEQ["R1>R2>R3"] : "Account break-in";
  if (rules.has("R4_KEY_ABUSE")) return TITLE_BY_SEQ["R4>R5>R3"];
  if (rules.has("R6_PATH_SCAN") || rules.has("R7_INJECTION")) return TITLE_BY_SEQ["R6>R7"];
  return LOCAL_RULE_PLAIN[c.steps[0]?.rule ?? "R1_CRED_STUFFING"];
}
export function localWatchTitle(h: RuleHit): string {
  return LOCAL_RULE_PLAIN[h.rule];
}
