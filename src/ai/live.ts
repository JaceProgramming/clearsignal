// respond: live Stage 2 call to claude-haiku-5-5. Server only. Any failure throws; assess falls back to cache.
import Anthropic from "@anthropic-ai/sdk";
import type { AiAssessment, AttackChain, LogEvent, MitreTag } from "@/types";

export const LIVE_MODEL = "claude-haiku-5-5";

const SCHEMA = {
  type: "object",
  properties: {
    impact: { type: "string", description: "Plain-English impact for a small IT team, 2-4 sentences." },
    mitre: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, name: { type: "string" }, tactic: { type: "string" } },
        required: ["id", "name", "tactic"],
        additionalProperties: false,
      },
    },
    riskScore: { type: "integer", description: "0 to 100" },
  },
  required: ["impact", "mitre", "riskScore"],
  additionalProperties: false,
} as const;

const SYSTEM =
  "You are a security analyst for a small company without a SOC. You get one correlated attack chain found by deterministic rules, with only the flagged log events. Explain the business impact in 2-4 plain sentences, map the chain to MITRE ATT&CK techniques (id, name, tactic), and give a 0-100 risk score. Base everything on the events given.";

export function buildPrompt(chain: AttackChain, flagged: LogEvent[]): string {
  return JSON.stringify({
    steps: chain.steps.map(({ index, rule, title, summary, ts }) => ({ index, rule, title, summary, ts })),
    entities: chain.entities,
    window: { start: chain.startTs, end: chain.endTs },
    events: flagged,
  });
}

export function parseAssessment(text: string): Pick<AiAssessment, "impact" | "mitre" | "riskScore"> {
  const o = JSON.parse(text) as { impact?: unknown; mitre?: unknown; riskScore?: unknown };
  if (typeof o.impact !== "string" || !o.impact.trim()) throw new Error("bad impact");
  if (!Array.isArray(o.mitre)) throw new Error("bad mitre");
  const mitre: MitreTag[] = o.mitre.map((m: { id?: unknown; name?: unknown; tactic?: unknown }) => {
    if (typeof m?.id !== "string" || typeof m.name !== "string" || typeof m.tactic !== "string") throw new Error("bad tag");
    return { id: m.id, name: m.name, tactic: m.tactic };
  });
  if (typeof o.riskScore !== "number" || !Number.isFinite(o.riskScore)) throw new Error("bad riskScore");
  return { impact: o.impact.trim(), mitre, riskScore: Math.max(0, Math.min(100, Math.round(o.riskScore))) };
}

/** The key is read on the server only and never logged or returned. */
export function apiKey(): string | undefined {
  const k = typeof process !== "undefined" ? process.env?.ANTHROPIC_API_KEY : undefined;
  return k && k.trim() ? k : undefined;
}

export async function callHaiku(chain: AttackChain, flagged: LogEvent[], timeoutMs: number) {
  const key = apiKey();
  if (!key) throw new Error("no key");
  const client = new Anthropic({ apiKey: key, timeout: timeoutMs, maxRetries: 0 });
  const res = await client.messages.create({
    model: LIVE_MODEL,
    max_tokens: 1024,
    system: SYSTEM,
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: buildPrompt(chain, flagged) }],
  });
  if (res.stop_reason !== "end_turn") throw new Error(`stop ${res.stop_reason}`);
  const text = res.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("no text");
  return parseAssessment(text.text);
}
