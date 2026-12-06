// respond: Stage 2. Live Gemini call when a local key is present, else (or on any error/timeout) the cache (D4).
import type { AiAssessment, AssessFn, AttackChain, LogEvent } from "@/types";
import { cachedFor } from "./cache";
import { apiKey, callGemini, LIVE_MODEL } from "./live";

export const MODEL = LIVE_MODEL;
export const DEFAULT_TIMEOUT_MS = 4000;

/** A live caller resolves with the model's fields or throws. Injected for tests. */
export type LiveCaller = (
  chain: AttackChain,
  flagged: LogEvent[],
  timeoutMs: number,
) => Promise<Pick<AiAssessment, "impact" | "mitre" | "riskScore">>;

// undefined = default (live Gemini when GEMINI_API_KEY is set locally); null = cache only. Tests override.
let override: LiveCaller | null | undefined;
export function setLiveCaller(fn: LiveCaller | null | undefined) { override = fn; }
function liveCallerNow(): LiveCaller | null {
  if (override !== undefined) return override;
  return apiKey() ? callGemini : null;
}

/** Only chain steps and their flagged events ever reach the LLM (hard rule 4). */
export function flaggedEvents(chain: AttackChain, events: LogEvent[]): LogEvent[] {
  const ids = new Set(chain.steps.flatMap((s) => s.eventIds));
  return events.filter((e) => ids.has(e.id));
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("stage2 timeout")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export const assess: AssessFn = async (chain, events, opts) => {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const t0 = performance.now();
  const liveCaller = liveCallerNow();
  if (liveCaller) {
    try {
      const live = await withTimeout(liveCaller(chain, flaggedEvents(chain, events), timeoutMs), timeoutMs);
      return { chainId: chain.id, ...live, source: "live", model: MODEL, stage2Ms: performance.now() - t0 };
    } catch {
      // fall through to cache
    }
  }
  return { chainId: chain.id, ...cachedFor(chain), source: "cache", stage2Ms: performance.now() - t0 };
};

/** Cache only, never calls the network. Used when the owner password was not given (Round 3). */
export const assessCached: AssessFn = async (chain) => {
  const t0 = performance.now();
  return { chainId: chain.id, ...cachedFor(chain), source: "cache", stage2Ms: performance.now() - t0 };
};
