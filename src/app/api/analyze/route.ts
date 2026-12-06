// POST /api/analyze: stateless (D6). Stage 1 detect, Stage 2 via AssessFn per chain, economics,
// then the admin alert (Round 3). Request extras travel as headers:
//   x-owner-pass: owner password. Accepted -> live Stage 2 and email allowed; otherwise cache only, no email.
//   x-auto-protect: off -> no auto-block alert.
//   x-alert: test -> owner only: send the alert email now, about the most serious chain.
// `events: []` is a valid request: it checks the password and returns no chains.
import type { AlertStatus, AnalyzeRequest, AnalyzeResponse, LogEvent, ScenarioId } from "@/types";
import { detect } from "@/engine/detect";
import { assess, assessCached } from "@/ai/assess";
import { isUnlocked } from "@/ai/gate";
import { notifyAdmin } from "@/ai/notify";
import { economics } from "@/respond/economics";

const SCENARIOS: ScenarioId[] = ["cred-stuffing", "api-key-abuse", "normal", "mixed", "upload"];
const MAX_EVENTS = 20_000;
const STAGE2_TIMEOUT_MS = 4000;

const bad = (status: number, error: string) => Response.json({ error }, { status });

function isEvent(x: unknown): x is LogEvent {
  if (!x || typeof x !== "object") return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.ts === "string" &&
    typeof e.ip === "string" &&
    typeof e.method === "string" &&
    typeof e.path === "string" &&
    typeof e.status === "number" &&
    typeof e.bytes === "number"
  );
}

export async function POST(req: Request): Promise<Response> {
  let body: Partial<AnalyzeRequest>;
  try {
    body = (await req.json()) as Partial<AnalyzeRequest>;
  } catch {
    return bad(400, "Body must be JSON: { scenario, events }");
  }
  const scenario = body?.scenario;
  const events = body?.events;
  if (!scenario || !SCENARIOS.includes(scenario)) return bad(400, "Unknown scenario");
  if (!Array.isArray(events)) return bad(400, "events must be an array of LogEvent");
  if (events.length > MAX_EVENTS) return bad(413, `Too many events (max ${MAX_EVENTS})`);
  if (!events.every(isEvent)) return bad(400, "events contains an invalid LogEvent");

  const unlocked = isUnlocked(req.headers.get("x-owner-pass"));
  const autoProtect = req.headers.get("x-auto-protect") !== "off";
  const test = req.headers.get("x-alert") === "test";
  const stage2 = unlocked ? assess : assessCached;

  const { stats, hits, chains } = detect(events, scenario);

  // Hard rule 4: the LLM only sees each chain's flagged events. With 0 chains it is not called.
  const byId = new Map(events.map((e) => [e.id, e]));
  const assessments = await Promise.all(
    chains.map((chain) => {
      const ids = new Set(chain.steps.flatMap((s) => s.eventIds));
      const flagged = [...ids].map((id) => byId.get(id)).filter((e): e is LogEvent => !!e);
      return stage2(chain, flagged, { timeoutMs: STAGE2_TIMEOUT_MS });
    }),
  );

  let alert: AlertStatus;
  try {
    alert = await notifyAdmin({ chains, assessments, stats, hits, unlocked, autoProtect, test });
  } catch {
    alert = { status: "failed", reason: "The alert email could not be sent." }; // notifyAdmin never throws; belt and braces
  }

  const res: AnalyzeResponse = {
    stats,
    hits,
    chains,
    assessments,
    economics: economics({ events, stats, hits, chains }),
    unlocked,
    alert,
  };
  return Response.json(res);
}
