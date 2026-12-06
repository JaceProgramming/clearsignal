// respond: cached Stage 2 assessments (DETECTION §4). Default demo path (D4).
import type { AiAssessment, AttackChain, MitreTag, RuleId, ScenarioId } from "@/types";

export const MITRE = {
  credStuffing: { id: "T1110.004", name: "Credential Stuffing", tactic: "Credential Access" },
  validAccounts: { id: "T1078", name: "Valid Accounts", tactic: "Initial Access" },
  exfilWeb: { id: "T1567", name: "Exfiltration Over Web Service", tactic: "Exfiltration" },
  credsInFiles: { id: "T1552.001", name: "Credentials In Files", tactic: "Credential Access" },
  cloudAccounts: { id: "T1078.004", name: "Cloud Accounts", tactic: "Initial Access" },
  accountManip: { id: "T1098", name: "Account Manipulation", tactic: "Persistence" },
  activeScanning: { id: "T1595", name: "Active Scanning", tactic: "Reconnaissance" },
  exploitPublicApp: { id: "T1190", name: "Exploit Public-Facing Application", tactic: "Initial Access" },
  passwordGuessing: { id: "T1110.001", name: "Password Guessing", tactic: "Credential Access" },
} satisfies Record<string, MitreTag>;

/** MITRE tags per rule, used for chains with no cached entry (uploads). */
export const RULE_MITRE: Record<RuleId, MitreTag[]> = {
  R1_CRED_STUFFING: [MITRE.credStuffing],
  R2_SUSPICIOUS_LOGIN: [MITRE.validAccounts],
  R3_BULK_EXPORT: [MITRE.exfilWeb],
  R4_KEY_ABUSE: [MITRE.credsInFiles, MITRE.cloudAccounts],
  R5_PRIVESC: [MITRE.accountManip],
  R6_PATH_SCAN: [MITRE.activeScanning],
  R7_INJECTION: [MITRE.exploitPublicApp],
  R8_BRUTE_FORCE: [MITRE.passwordGuessing],
};

type Cached = Pick<AiAssessment, "impact" | "mitre" | "riskScore">;

export const CACHED: Partial<Record<ScenarioId, Cached>> = {
  "cred-stuffing": {
    impact:
      "An attacker tried stolen passwords against many accounts from one IP until one worked. They then signed in as that user and downloaded customer, invoice and contact exports. Treat the account as compromised and the exported data as leaked: block the IP, end the session and reset the password.",
    mitre: [MITRE.credStuffing, MITRE.validAccounts, MITRE.exfilWeb],
    riskScore: 92,
  },
  "api-key-abuse": {
    impact:
      "A CI service key leaked and is being used from several outside IPs. With it the attacker changed a user's role, created a new admin user, and pulled large data exports. Revoke the key now, undo the role and user changes, and treat the exported data as leaked.",
    mitre: [MITRE.credsInFiles, MITRE.cloudAccounts, MITRE.accountManip, MITRE.exfilWeb],
    riskScore: 88,
  },
};

/** Round 3: the R6 -> R7 story (site scan, then attempts to trick the site). Probing only: below 80. */
export const CACHED_SCAN: Cached = {
  impact:
    "One outside address combed the website for hidden admin pages and backup files, then sent requests designed to trick the site into handing over data or server files. These logs show probing, not a confirmed break-in: no account was used and no large download followed. Block the address, and ask whoever maintains the website to apply the latest updates and confirm those requests were rejected.",
  mitre: [MITRE.activeScanning, MITRE.exploitPublicApp],
  riskScore: 74,
};

/** The chain's rule sequence, e.g. "R1>R2>R3". */
export function chainKey(chain: AttackChain): string {
  return chain.steps.map((s) => s.rule.split("_")[0]).join(">");
}

/** Cached answers keyed by rule sequence (Round 3: one log, several stories, all with scenario 'mixed'). */
const BY_SEQUENCE: { re: RegExp; answer: Cached }[] = [
  { re: /^R1>R2>R3(>R1)*$/, answer: CACHED["cred-stuffing"]! }, // a pivoted chain (R1>R2>R3>R1) keeps the A answer
  { re: /^R4>R5>R3$/, answer: CACHED["api-key-abuse"]! },
  { re: /^R6>R7$/, answer: CACHED_SCAN },
];

/** Cached assessment for a chain: by rule sequence, else the scenario entry, else built from the chain itself. */
export function cachedFor(chain: AttackChain): Cached {
  const key = chainKey(chain);
  const hit = BY_SEQUENCE.find((x) => x.re.test(key))?.answer ?? CACHED[chain.scenario];
  if (hit) return hit;
  const seen = new Set<string>();
  const mitre: MitreTag[] = [];
  for (const s of chain.steps)
    for (const t of RULE_MITRE[s.rule])
      if (!seen.has(t.id)) { seen.add(t.id); mitre.push(t); }
  const impact = chain.steps.map((s) => s.summary.replace(/\.?$/, ".")).join(" ");
  return { impact, mitre, riskScore: Math.min(95, 60 + 10 * chain.steps.length) };
}
