# Data contract

At T+0 the code block below is pasted unchanged into `src/types.ts`, which is then locked by a hook. Every session imports types only from `@/types`. Proposed changes go to the coordinating session first and need the user's unlock.

```ts
// src/types.ts: Signal in the Noise shared contract. LOCKED. Source: docs/CONTRACT.md

// 'mixed' (Round 3): the one bundled sample log with several attacks plus normal traffic.
export type ScenarioId = 'cred-stuffing' | 'api-key-abuse' | 'normal' | 'mixed' | 'upload';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** One raw log line. Synthetic data only. */
export interface LogEvent {
  id: string;              // stable within a dataset, e.g. "A-000123"
  ts: string;              // ISO 8601 UTC; rules use this, never the wall clock
  ip: string;
  user?: string;
  apiKey?: string;         // key identifier, never a secret value
  sessionId?: string;
  role?: 'user' | 'admin' | 'service';
  method: HttpMethod;
  path: string;
  status: number;
  bytes: number;
  ua?: string;
}

export type RuleId =
  | 'R1_CRED_STUFFING'
  | 'R2_SUSPICIOUS_LOGIN'
  | 'R3_BULK_EXPORT'
  | 'R4_KEY_ABUSE'
  | 'R5_PRIVESC'
  | 'R6_PATH_SCAN'       // Round 3
  | 'R7_INJECTION'       // Round 3
  | 'R8_BRUTE_FORCE';    // Round 3

export type EntityKind = 'ip' | 'user' | 'apiKey' | 'session';

export interface Entity {
  kind: EntityKind;
  value: string;
}

/** One Stage 1 rule firing. A hit alone is a "watch"; chains need 2+ correlated hits. */
export interface RuleHit {
  id: string;
  rule: RuleId;
  entity: Entity;
  firstTs: string;
  lastTs: string;
  eventIds: string[];      // the flagged raw events behind this hit
  summary: string;         // one plain sentence, e.g. "42 failed logins from 203.0.113.7 in 60 s"
}

export interface ChainStep {
  index: number;           // 1-based, ordered by ts
  rule: RuleId;
  title: string;           // short card title, e.g. "Credential stuffing"
  summary: string;
  ts: string;
  eventIds: string[];      // linked raw logs shown when the card expands
}

export interface AttackChain {
  id: string;
  scenario: ScenarioId;
  steps: ChainStep[];      // 1..6 steps
  entities: { ips: string[]; users: string[]; apiKeys: string[] };
  startTs: string;
  endTs: string;
}

export interface Stage1Stats {
  raw: number;
  flagged: number;         // distinct events referenced by any RuleHit
  dropped: number;         // raw - flagged
  droppedPct: number;      // 0..100, one decimal
  chains: number;
  stage1Ms: number;        // performance.now(); the displayed value is measured in the browser (DECISIONS D17)
}

export interface MitreTag {
  id: string;              // e.g. "T1110.004"
  name: string;
  tactic: string;
}

/** Stage 2 output for one chain. */
export interface AiAssessment {
  chainId: string;
  impact: string;          // plain-English, 2-4 sentences
  mitre: MitreTag[];
  riskScore: number;       // 0..100
  source: 'live' | 'cache';
  model?: string;
  stage2Ms: number;
}

export interface CostEstimate {
  events: number;
  estTokens: number;
  estUsd: number;
  estSeconds: number;
}

/** Noise-Shield economics badge. All figures are estimates ("est."). */
export interface Economics {
  withoutFilter: CostEstimate;
  withFilter: CostEstimate;
  pricingNote: string;     // model + price source date
}

export interface AnalyzeRequest {
  scenario: ScenarioId;
  events: LogEvent[];
}

export interface AnalyzeResponse {
  stats: Stage1Stats;
  hits: RuleHit[];
  chains: AttackChain[];
  assessments: AiAssessment[]; // one per chain; empty when no chains (AI not called)
  economics: Economics;
  unlocked?: boolean;      // Round 3: true when the owner password was accepted (live AI + email allowed)
  alert?: AlertStatus;     // Round 3: outcome of the admin alert email for this request
}

/** Round 3. What the policy does with one chain's risk score (respond: `decide`). */
export type AutoDecision = 'auto-block' | 'needs-approval' | 'watch';

/** Round 3. Result of the admin alert email. Never contains the full address or any key. */
export interface AlertStatus {
  status: 'sent' | 'skipped' | 'failed';
  to?: string;             // masked, e.g. "j***@example.test"
  reason?: string;         // one plain sentence when skipped or failed
}

export interface RemediationPlan {
  chainId: string;
  attackerIps: string[];
  nginxRule: string;
  wafRule: string;
  revokeCommands: string[];
}

export type IncidentStatus =
  | 'idle'
  | 'streaming'
  | 'analyzing'
  | 'active-breach'
  | 'contained'
  | 'all-clear';

export interface AuditEntry {
  ts: string;              // wall-clock ISO time of the analyst action
  actor: 'analyst' | 'system';
  action: string;
  detail?: string;
}

// Cross-lane function signatures (engine <-> respond <-> ui)

/** engine: the committed dataset for a bundled scenario. */
export type LoadScenarioFn = (id: Exclude<ScenarioId, 'upload'>) => LogEvent[];

/** engine: upload parser (D7). Throws an Error with a one-line message on bad input. */
export type ParseUploadFn = (text: string, filename: string) => LogEvent[];

/** engine: pure and deterministic. No I/O, no Date.now(). */
export type DetectFn = (events: LogEvent[], scenario: ScenarioId) => {
  stats: Stage1Stats;
  hits: RuleHit[];
  chains: AttackChain[];
};

/** respond: Stage 2. Must resolve (falls back to cache) within timeoutMs. */
export type AssessFn = (
  chain: AttackChain,
  events: LogEvent[],
  opts?: { timeoutMs?: number },
) => Promise<AiAssessment>;

/** respond: economics for the badge. */
export type EconomicsFn = (input: {
  events: LogEvent[];
  stats: Stage1Stats;
  hits: RuleHit[];
  chains: AttackChain[];
}) => Economics;

/** respond: remediation actions for the drawer. */
export type PlanFn = (chain: AttackChain, events: LogEvent[]) => RemediationPlan;

/** respond: Markdown incident report for download. */
export type ReportFn = (input: {
  chain: AttackChain;
  assessment: AiAssessment;
  plan: RemediationPlan;
  stats: Stage1Stats;
  audit: AuditEntry[];
}) => string;

/** respond: post-containment attacker traffic (D10: 1 per 800 ms for 15 s). */
export type AttackerStreamFn = (
  chain: AttackChain,
  startTs: string,
) => { delayMs: number; event: LogEvent }[];
```

## Module exports

Import paths and export names are fixed. At T+0, `main` creates a typed stub for every row (returns empty or zero values; `assess` resolves with `source: 'cache'`), so each lane typechecks before the others merge. The owner replaces the stub.

| Import from | Export | Type | Owner |
|---|---|---|---|
| `@/data/scenarios` | `loadScenario` | `LoadScenarioFn` | engine |
| `@/data/parse` | `parseUpload` | `ParseUploadFn` | engine |
| `@/engine/detect` | `detect` | `DetectFn` | engine |
| `@/ai/assess` | `assess` | `AssessFn` | respond |
| `@/respond/economics` | `economics` | `EconomicsFn` | respond |
| `@/respond/plan` | `buildPlan` | `PlanFn` | respond |
| `@/respond/report` | `buildReport` | `ReportFn` | respond |
| `@/respond/attackerStream` | `attackerStream` | `AttackerStreamFn` | respond |
