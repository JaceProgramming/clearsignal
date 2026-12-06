// respond: live Stage 2 call to gemini-3.1-flash-lite (Gemini API, REST). Server only.
// Local use only: the key comes from GEMINI_API_KEY in the local dev environment and is never set
// on Cloudflare, so the deployed app always uses the cache. Any failure throws; assess falls back to cache.
import type { AiAssessment, AttackChain, LogEvent, MitreTag } from "@/types";

export const LIVE_MODEL = "gemini-3.1-flash-lite";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${LIVE_MODEL}:generateContent`;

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
      },
    },
    riskScore: { type: "integer", description: "0 to 100", minimum: 0, maximum: 100 },
  },
  required: ["impact", "mitre", "riskScore"],
} as const;

const SYSTEM =
  "You are a security analyst for a small company without a SOC. You get one correlated attack chain found by deterministic rules, with only the flagged log events. Explain the business impact in 2-4 plain sentences, map the chain to MITRE ATT&CK techniques (id, name, tactic), and give a 0-100 risk score. Base everything on the events given. " +
  "Score with this rubric: 90 or higher when data theft is confirmed after an account or key takeover; 80 to 89 for an account or key takeover or admin changes without confirmed data theft; below 80 when the events show only probing and failed attempts. " +
  "Write the impact in plain words for a business owner who is not technical: no jargon, no technique ids, no abbreviations; say what happened, what it means for the business, and what to do first.";

export function buildPrompt(chain: AttackChain, flagged: LogEvent[]): string {
  return JSON.stringify({
    steps: chain.steps.map(({ index, rule, title, summary, ts }) => ({ index, rule, title, summary, ts })),
    entities: chain.entities,
    window: { start: chain.startTs, end: chain.endTs },
    events: flagged,
  });
}

/** Request body for generateContent. Exported for tests (no network). */
export function buildRequest(chain: AttackChain, flagged: LogEvent[]) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: buildPrompt(chain, flagged) }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: SCHEMA, maxOutputTokens: 1024, temperature: 0 },
  };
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

type GeminiResponse = {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
};

/** Pulls the answer text out of a generateContent response; throws unless it finished normally. */
export function responseText(res: GeminiResponse): string {
  const c = res.candidates?.[0];
  if (!c || c.finishReason !== "STOP") throw new Error(`finish ${c?.finishReason ?? "none"}`);
  const text = (c.content?.parts ?? []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("");
  if (!text) throw new Error("no text");
  return text;
}

/** The key is read on the server only and never logged or returned. */
export function apiKey(): string | undefined {
  const k = typeof process !== "undefined" ? process.env?.GEMINI_API_KEY : undefined;
  return k && k.trim() ? k.trim() : undefined;
}

export async function callGemini(chain: AttackChain, flagged: LogEvent[], timeoutMs: number) {
  const key = apiKey();
  if (!key) throw new Error("no key");
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(buildRequest(chain, flagged)),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`gemini ${r.status}`);
  return parseAssessment(responseText((await r.json()) as GeminiResponse));
}
