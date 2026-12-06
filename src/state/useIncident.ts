"use client";
// Client state for the dashboard (D6): replay, status machine, containment, audit, 403 stream.
import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalyzeResponse, AuditEntry, IncidentStatus, LogEvent, RemediationPlan, ScenarioId } from "@/types";
import { analyze, briefFor, detectLocal, economicsFor, getEvents, measureStage1, parseUpload, pivotFor, plansFor, reportFor, sampleAccessLog, streamFor } from "./source";

export type FeedMode = "raw" | "signal";
export type Classify = "none" | "flagged" | "full";
export interface FeedEvent extends LogEvent { blocked?: boolean; pivot?: boolean }

const DRIP_MS = 2500;
const MIN_ANALYZE_MS = 1200;
const UPLOAD_MAX = 2 * 1024 * 1024;

export const SCENARIO_LABEL: Record<ScenarioId, string> = {
  "cred-stuffing": "Cred Stuffing → Exfil",
  "api-key-abuse": "API Key → PrivEsc",
  normal: "Normal Traffic",
  mixed: "Sample log",
  upload: "Upload",
};

export interface IncidentState {
  scenario: ScenarioId;
  status: IncidentStatus;
  mode: FeedMode;
  events: LogEvent[] | null;
  shown: number;
  classify: Classify;
  extra: FeedEvent[];
  blockedCount: number;
  containedAt: number | null;
  containing: boolean;
  audit: AuditEntry[];
  expanded: string[];
  response: AnalyzeResponse | null;
  plans: RemediationPlan[];
  stage1Ms: number;
  upload: { name: string; events: LogEvent[] } | null;
  uploadMsg: { err: boolean; text: string } | null;
  error: string | null;
  pivoting: boolean;
  pivoted: boolean;
  pivotBanner: string | null;
}

const initial: IncidentState = {
  scenario: "cred-stuffing", status: "idle", mode: "raw", events: null, shown: 0, classify: "none",
  extra: [], blockedCount: 0, containedAt: null, containing: false, audit: [], expanded: [],
  response: null, plans: [], stage1Ms: 0, upload: null, uploadMsg: null, error: null,
  pivoting: false, pivoted: false, pivotBanner: null,
};

export function useIncident() {
  const [s, setS] = useState<IncidentState>(initial);
  const ref = useRef(s);
  ref.current = s;
  const timers = useRef<number[]>([]);
  const frames = useRef<number[]>([]);
  const runId = useRef(0);

  const patch = useCallback((p: Partial<IncidentState> | ((s: IncidentState) => Partial<IncidentState>)) => {
    setS((prev) => ({ ...prev, ...(typeof p === "function" ? p(prev) : p) }));
  }, []);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const clearTimers = () => {
    timers.current.forEach((t) => clearTimeout(t));
    frames.current.forEach((f) => cancelAnimationFrame(f));
    timers.current = []; frames.current = [];
  };
  useEffect(() => clearTimers, []);

  const audit = useCallback((actor: AuditEntry["actor"], action: string, detail?: string) => {
    const e: AuditEntry = { ts: new Date().toISOString(), actor, action, detail };
    setS((prev) => ({ ...prev, audit: [e, ...prev.audit] }));
  }, []);

  const busy = s.status === "streaming" || s.status === "analyzing";

  const reset = useCallback((scenario?: ScenarioId) => {
    clearTimers();
    runId.current++;
    setS((prev) => ({ ...initial, scenario: scenario ?? prev.scenario, upload: prev.upload, uploadMsg: prev.uploadMsg }));
  }, []);

  const selectScenario = useCallback((sc: ScenarioId) => {
    const cur = ref.current;
    if (cur.status === "streaming" || cur.status === "analyzing") return;
    reset(sc);
  }, [reset]);

  const simulate = useCallback(() => {
    const cur = ref.current;
    if (cur.status === "streaming" || cur.status === "analyzing") return;
    const scenario = cur.scenario;
    let events: LogEvent[];
    if (scenario === "upload") {
      if (!cur.upload) return;
      events = cur.upload.events;
    } else {
      events = getEvents(scenario);
    }
    clearTimers();
    const id = ++runId.current;
    setS((prev) => ({ ...initial, scenario, upload: prev.upload, uploadMsg: prev.uploadMsg, events, status: "streaming" }));
    audit("system", `Replay started: ${SCENARIO_LABEL[scenario]}`, `${events.length.toLocaleString("en-US")} events`);

    // Stage 1+2 run in parallel with the drip; the drip is presentation only.
    const pending = analyze(scenario, events);
    pending.catch(() => undefined);

    const total = events.length;
    const t0 = performance.now();
    const tick = (now: number) => {
      if (id !== runId.current) return;
      const shown = Math.min(total, Math.ceil((total * (now - t0)) / DRIP_MS));
      patch({ shown });
      if (shown < total) frames.current.push(requestAnimationFrame(tick));
      else later(() => void finish(id, scenario, events, pending), 150);
    };
    frames.current.push(requestAnimationFrame(tick));
  }, [audit, patch]);

  const finish = async (id: number, scenario: ScenarioId, events: LogEvent[], pending: Promise<AnalyzeResponse>) => {
    const stage1Ms = measureStage1(events, scenario);
    const started = performance.now();
    let response: AnalyzeResponse;
    try {
      response = await pending;
    } catch (err) {
      if (id !== runId.current) return;
      patch({ status: "idle", error: (err as Error).message });
      audit("system", "Analysis failed", (err as Error).message);
      return;
    }
    if (id !== runId.current) return;
    const st = response.stats;
    patch({ status: "analyzing", classify: "flagged", mode: "signal", response, stage1Ms });
    audit("system", `Stage 1: ${st.flagged} of ${st.raw.toLocaleString("en-US")} flagged, ${st.chains} chain${st.chains === 1 ? "" : "s"}`, `${st.droppedPct.toFixed(1)}% dropped`);
    const wait = Math.max(0, MIN_ANALYZE_MS - (performance.now() - started));
    later(() => {
      if (id !== runId.current) return;
      if (response.chains.length) {
        const plans = plansFor(scenario, response.chains, events);
        patch({ status: "active-breach", classify: "full", plans });
        response.assessments.forEach((a) =>
          audit("system", `Stage 2: impact ${a.source === "cache" ? "from cache" : "live"}, risk ${a.riskScore}`, a.mitre.map((m) => m.id).join(" ")));
      } else {
        patch({ status: "all-clear", classify: "full" });
        audit("system", "All clear: AI not called", `${response.chains.length} chains`);
      }
    }, wait);
  };

  const contain = useCallback((actor: AuditEntry["actor"] = "analyst") => {
    const cur = ref.current;
    if (cur.status !== "active-breach" || cur.containing || !cur.response || !cur.events) return;
    const id = runId.current;
    patch({ containing: true });
    later(() => {
      if (id !== runId.current) return;
      const resp = ref.current.response!;
      const evs = ref.current.events!;
      const plans = ref.current.plans;
      patch({ status: "contained", containing: false, containedAt: Date.now(), mode: "signal", pivotBanner: null });
      const ips = plans.flatMap((p) => p.attackerIps);
      const revokes = plans.reduce((n, p) => n + p.revokeCommands.length, 0);
      audit(actor, resp.chains.length > 1 ? `Contain ${resp.chains.length} Threats` : "Contain Threat", `blocked ${ips.join(", ")}; ${revokes} revoke commands issued`);

      const lastTs = new Date(Date.parse(evs[evs.length - 1].ts) + 5000).toISOString();
      const tag = Date.now().toString(36);
      let lastDelay = 0;
      for (const chain of resp.chains) {
        for (const { delayMs, event } of streamFor(chain, lastTs)) {
          lastDelay = Math.max(lastDelay, delayMs);
          later(() => {
            if (id !== runId.current) return;
            setS((prev) => ({ ...prev, extra: [...prev.extra, { ...event, id: `${chain.id}:${event.id}:${tag}`, blocked: true }], blockedCount: prev.blockedCount + 1 }));
          }, delayMs);
        }
      }
      // benign trickle so Raw view shows other traffic still getting 200
      const flagged = new Set(resp.hits.flatMap((h) => h.eventIds));
      const bg = evs.filter((e) => !flagged.has(e.id) && e.status < 400);
      if (bg.length) {
        for (let t = 400; t <= lastDelay; t += 600) {
          later(() => {
            if (id !== runId.current) return;
            const src = bg[(t * 7) % bg.length];
            setS((prev) => ({ ...prev, extra: [...prev.extra, { ...src, id: `T-${t}-${tag}`, ts: new Date(Date.parse(lastTs) + t).toISOString() }] }));
          }, t);
        }
      }
      later(() => {
        if (id !== runId.current) return;
        audit("system", `Attacker stream ended: ${ref.current.blockedCount} requests blocked (403)`, resp.chains.map((c) => c.id).join(", "));
      }, lastDelay + 100);
    }, 300);
  }, [audit, patch]);

  const copy = useCallback(async (label: string, text: string, actor: AuditEntry["actor"] = "analyst"): Promise<boolean> => {
    audit(actor, `Copied ${label}`);
    try {
      // without focus the clipboard promise can stay pending: give up after 1.5 s
      return await Promise.race([
        navigator.clipboard.writeText(text).then(() => true),
        new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
      ]);
    } catch {
      return false;
    }
  }, [audit]);

  const downloadReport = useCallback(() => {
    const cur = ref.current;
    const resp = cur.response;
    if (!resp || !resp.chains.length) return;
    const now = new Date();
    const md = resp.chains.map((chain) => {
      const assessment = resp.assessments.find((a) => a.chainId === chain.id) ?? resp.assessments[0];
      const plan = cur.plans.find((p) => p.chainId === chain.id) ?? cur.plans[0];
      return reportFor({ chain, assessment, plan, stats: resp.stats, audit: cur.audit });
    }).join("\n\n---\n\n");
    const name = `incident-${resp.chains[0].id}-${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}.md`;
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    audit("analyst", "Downloaded incident report", name);
  }, [audit]);

  const setMode = useCallback((mode: FeedMode) => patch({ mode }), [patch]);
  const toggleStep = useCallback((key: string) => patch((p) => ({
    expanded: p.expanded.includes(key) ? p.expanded.filter((k) => k !== key) : [...p.expanded, key],
  })), [patch]);

  const takeFile = useCallback(async (file: File | undefined) => {
    const cur = ref.current;
    if (!file || cur.status === "streaming" || cur.status === "analyzing") return;
    if (file.size > UPLOAD_MAX) {
      patch({ uploadMsg: { err: true, text: `${file.name}: over the 2 MB limit` } });
      return;
    }
    try {
      const text = await file.text();
      const events = parseUpload(text, file.name);
      if (!events.length) throw new Error("no log events found");
      clearTimers();
      runId.current++;
      setS({ ...initial, scenario: "upload", upload: { name: file.name, events }, uploadMsg: { err: false, text: `${file.name}: ${events.length.toLocaleString("en-US")} events` } });
    } catch (err) {
      patch({ uploadMsg: { err: true, text: `${file.name}: ${(err as Error).message}` } });
    }
  }, [patch]);


  const briefText = useCallback((): string | null => {
    const cur = ref.current;
    const resp = cur.response;
    if (!resp || !resp.chains.length) return null;
    return resp.chains.map((chain) => {
      const assessment = resp.assessments.find((a) => a.chainId === chain.id) ?? resp.assessments[0];
      const plan = cur.plans.find((p) => p.chainId === chain.id) ?? cur.plans[0];
      return briefFor({ chain, assessment, plan, stats: resp.stats, audit: cur.audit });
    }).join("\n\n");
  }, []);

  const copyBrief = useCallback(async (): Promise<boolean> => {
    const text = briefText();
    if (!text) return false;
    return copy("exec summary", text);
  }, [briefText, copy]);

  const downloadSample = useCallback(() => {
    const text = sampleAccessLog();
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url; a.download = "access.log";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    audit("analyst", "Downloaded sample access.log", `${text.split("\n").filter(Boolean).length.toLocaleString("en-US")} lines, scenario Cred Stuffing`);
  }, [audit]);

  /** H8: the attacker moves to a fresh IP after containment. */
  const pivot = useCallback(() => {
    const cur = ref.current;
    if (cur.status !== "contained" || cur.pivoting || cur.pivoted || !cur.response || !cur.events) return;
    const chain = cur.response.chains[0];
    const evs = cur.events;
    const stream = pivotFor(chain, evs);
    if (!stream.length) return;
    const id = runId.current;
    const ip = stream[0].event.ip;
    patch({ pivoting: true, pivoted: true });
    audit("analyst", "Simulated attacker switching IP", `${stream.length.toLocaleString("en-US")} login attempts from a new address`);
    let last = 0;
    for (const { delayMs, event } of stream) {
      last = Math.max(last, delayMs);
      later(() => {
        if (id !== runId.current) return;
        setS((prev) => ({ ...prev, extra: [...prev.extra, { ...event, pivot: true }] }));
      }, delayMs);
    }
    later(() => {
      if (id !== runId.current) return;
      const prev = ref.current;
      const resp = prev.response!;
      const all = [...evs, ...stream.map((x) => x.event)];
      const r = detectLocal(all, prev.scenario);
      const assessments = r.chains.map((c, i) => {
        const a = resp.assessments.find((x) => x.chainId === c.id) ?? resp.assessments[i] ?? resp.assessments[0];
        return { ...a, chainId: c.id };
      });
      const plans = plansFor(prev.scenario, r.chains, all);
      const target = r.chains.find((c) => c.entities.ips.includes(ip)) ?? r.chains[0];
      const step = target?.steps.find((st) => st.eventIds.some((eid) => stream.some((x) => x.event.id === eid)));
      const banner = `Attacker moved to ${ip}: step ${step?.index ?? target?.steps.length ?? 0} added`;
      // events grows, shown stays: the pivot rows are already in the feed via extra
      patch({
        events: all, response: { ...resp, stats: r.stats, hits: r.hits, chains: r.chains, assessments, economics: economicsFor({ events: all, stats: r.stats, hits: r.hits, chains: r.chains }) },
        plans, stage1Ms: r.stage1Ms, status: "active-breach", pivoting: false, pivotBanner: banner,
      });
      audit("system", `Attacker moved to ${ip}`, `step ${step?.index ?? "?"} added; Stage 1 re-run: ${r.stats.chains} chain${r.stats.chains === 1 ? "" : "s"}`);
    }, last + 400);
  }, [audit, patch]);

  const canPivot = (() => {
    if (s.status !== "contained" || s.pivoted || !s.response?.chains.length || !s.events) return false;
    return s.response.chains[0].steps.some((st) => st.rule === "R1_CRED_STUFFING");
  })();

  const getState = useCallback(() => ref.current, []);

  return { s, busy, getState, audit, copyBrief, downloadSample, pivot, canPivot, reset, selectScenario, simulate, contain, copy, downloadReport, setMode, toggleStep, takeFile };
}

export type Incident = ReturnType<typeof useIncident>;
