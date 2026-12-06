"use client";
// Client state (D6, Round 3): one run button, per-chain blocks with Undo, auto-protect, owner lock,
// audit log and one 403 stream per blocked chain.
import { useCallback, useEffect, useRef, useState } from "react";
import type { AlertStatus, AnalyzeResponse, AuditEntry, AutoDecision, IncidentStatus, LogEvent, RemediationPlan, ScenarioId } from "@/types";
import { analyze, briefFor, checkOwner, decide, getEvents, measureStage1, parseUpload, plansFor, QUIET, reportFor, SAMPLE, sampleAccessLog, streamFor } from "./source";

export type FeedMode = "raw" | "signal";
export type Classify = "none" | "flagged" | "full";
export interface FeedEvent extends LogEvent { blocked?: boolean }
export type BlockBy = "auto" | "manual";
export interface Block { by: BlockBy; at: number; count: number }
export type OwnerState = "off" | "checking" | "on" | "wrong" | "error";

const DRIP_MS = 2000;
const MIN_ANALYZE_MS = 1200;
const UPLOAD_MAX = 2 * 1024 * 1024;
const PASS_KEY = "sitn-owner-pass";
const ADV_KEY = "sitn-advanced";
export type TestMail = "idle" | "sending" | AlertStatus;

export const SCENARIO_LABEL: Record<ScenarioId, string> = {
  "cred-stuffing": "Sample log",
  "api-key-abuse": "Sample log (key)",
  normal: "Quiet day",
  mixed: "Sample log",
  upload: "Your file",
};

export interface IncidentState {
  scenario: ScenarioId;
  status: IncidentStatus;
  mode: FeedMode;
  events: LogEvent[] | null;
  shown: number;
  classify: Classify;
  extra: FeedEvent[];
  blocks: Record<string, Block>;
  audit: AuditEntry[];
  expanded: string[];
  response: AnalyzeResponse | null;
  plans: RemediationPlan[];
  stage1Ms: number;
  upload: { name: string; events: LogEvent[] } | null;
  uploadMsg: { err: boolean; text: string } | null;
  error: string | null;
  autoProtect: boolean;
  owner: OwnerState;
  ownerPass: string;
  advanced: boolean;
  testMail: TestMail;
}

const initialRun = {
  status: "idle" as IncidentStatus, mode: "raw" as FeedMode, events: null, shown: 0, classify: "none" as Classify,
  extra: [], blocks: {}, audit: [], expanded: [], response: null, plans: [], stage1Ms: 0, error: null, testMail: "idle" as TestMail,
};
const initial: IncidentState = {
  ...initialRun, scenario: SAMPLE, upload: null, uploadMsg: null, autoProtect: true, owner: "off", ownerPass: "", advanced: false,
};

/** Policy tier of one chain (undefined assessment counts as watch). */
export function tierOf(resp: AnalyzeResponse, chainId: string): AutoDecision {
  return decide(resp.assessments.find((a) => a.chainId === chainId));
}

/** active-breach while a non-watch chain is unblocked; contained when all of those are blocked. */
function statusFor(resp: AnalyzeResponse, blocks: Record<string, Block>): IncidentStatus {
  if (!resp.chains.length) return "all-clear";
  const open = resp.chains.some((c) => tierOf(resp, c.id) !== "watch" && !blocks[c.id]);
  return open ? "active-breach" : "contained";
}

export function useIncident() {
  const [s, setS] = useState<IncidentState>(initial);
  const ref = useRef(s);
  ref.current = s;
  const timers = useRef<number[]>([]);
  const frames = useRef<number[]>([]);
  const runId = useRef(0);
  const streamGen = useRef<Record<string, number>>({});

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

  // ---------- blocks ----------
  const block = useCallback((chainId: string, by: BlockBy) => {
    const cur = ref.current;
    const resp = cur.response;
    const chain = resp?.chains.find((c) => c.id === chainId);
    if (!resp || !chain || !cur.events || cur.blocks[chainId]) return;
    const id = runId.current;
    const gen = (streamGen.current[chainId] ?? 0) + 1;
    streamGen.current[chainId] = gen;
    setS((prev) => {
      const blocks = { ...prev.blocks, [chainId]: { by, at: Date.now(), count: 0 } };
      return { ...prev, blocks, status: prev.response ? statusFor(prev.response, blocks) : prev.status };
    });
    const plan = cur.plans.find((p) => p.chainId === chainId);
    const ips = plan?.attackerIps.length ? plan.attackerIps : chain.entities.ips;
    audit(by === "auto" ? "system" : "analyst", by === "auto" ? "Auto-protect: blocked (demo block)" : "Blocked (demo block)", `${chainId}: ${ips.join(", ")}`);

    const evs = cur.events;
    const lastTs = new Date(Date.parse(evs[evs.length - 1]?.ts ?? new Date().toISOString()) + 5000).toISOString();
    const tag = `${gen}-${Date.now().toString(36)}`;
    let lastDelay = 0;
    for (const { delayMs, event } of streamFor(chain, lastTs)) {
      lastDelay = Math.max(lastDelay, delayMs);
      later(() => {
        if (id !== runId.current || streamGen.current[chainId] !== gen) return;
        setS((prev) => {
          const b = prev.blocks[chainId];
          if (!b) return prev;
          return {
            ...prev,
            extra: [...prev.extra, { ...event, id: `${chainId}:${event.id}:${tag}`, blocked: true }],
            blocks: { ...prev.blocks, [chainId]: { ...b, count: b.count + 1 } },
          };
        });
      }, delayMs);
    }
    later(() => {
      if (id !== runId.current || streamGen.current[chainId] !== gen) return;
      const b = ref.current.blocks[chainId];
      if (b) audit("system", `Attacker kept trying: ${b.count.toLocaleString("en-US")} requests refused (403)`, chainId);
    }, lastDelay + 100);
  }, [audit]);

  const unblock = useCallback((chainId: string) => {
    const cur = ref.current;
    if (!cur.blocks[chainId]) return;
    streamGen.current[chainId] = (streamGen.current[chainId] ?? 0) + 1;
    setS((prev) => {
      const blocks = { ...prev.blocks };
      delete blocks[chainId];
      return { ...prev, blocks, status: prev.response ? statusFor(prev.response, blocks) : prev.status };
    });
    audit("analyst", "Undo block", chainId);
  }, [audit]);

  // ---------- run ----------
  const finish = async (id: number, scenario: ScenarioId, events: LogEvent[], pending: Promise<AnalyzeResponse>) => {
    const stage1Ms = measureStage1(events, scenario);
    const started = performance.now();
    let response: AnalyzeResponse;
    try {
      response = await pending;
    } catch (err) {
      if (id !== runId.current) return;
      patch({ status: "idle", error: "We could not check the logs. Please try again." });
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
      if (!response.chains.length) {
        patch({ status: "all-clear", classify: "full" });
        audit("system", "All clear: AI not called", "0 chains");
        return;
      }
      const plans = plansFor(scenario, response.chains, events);
      patch({ status: statusFor(response, {}), classify: "full", plans });
      response.assessments.forEach((a) =>
        audit("system", `Stage 2: impact ${a.source === "cache" ? "from cache" : "live"}, risk ${a.riskScore}, ${decide(a)}`, `${a.chainId} ${a.mitre.map((m) => m.id).join(" ")}`));
      if (response.alert) audit("system", `Admin email: ${response.alert.status}`, response.alert.to ?? response.alert.reason);
      if (ref.current.autoProtect) {
        // block() reads ref.current, which React refreshes only on render. A slow live answer makes wait 0,
        // so this runs before that render: hand block() this run's response and plans first.
        ref.current = { ...ref.current, response, plans, events };
        for (const c of response.chains) if (tierOf(response, c.id) === "auto-block") block(c.id, "auto");
      }
    }, wait);
  };

  const start = useCallback((scenario: ScenarioId, events: LogEvent[], upload: IncidentState["upload"] = null, uploadMsg: IncidentState["uploadMsg"] = null) => {
    clearTimers();
    streamGen.current = {};
    const id = ++runId.current;
    setS((prev) => ({ ...prev, ...initialRun, scenario, upload, uploadMsg, events, status: "streaming" }));
    audit("system", `Check started: ${SCENARIO_LABEL[scenario]}`, `${events.length.toLocaleString("en-US")} lines`);

    const cur = ref.current;
    // Stage 1+2 run in parallel with the drip; the drip is presentation only.
    const pending = analyze(scenario, events, { pass: cur.owner === "on" ? cur.ownerPass : undefined, autoProtect: cur.autoProtect });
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
    // finish is recreated per render but only reads refs and stable callbacks
  }, [audit, patch]);

  const check = useCallback((kind: "sample" | "quiet" = "sample") => {
    const cur = ref.current;
    if (cur.status === "streaming" || cur.status === "analyzing") return;
    const sc = kind === "quiet" ? QUIET : SAMPLE;
    start(sc, getEvents(sc));
  }, [start]);

  const takeFile = useCallback(async (file: File | undefined) => {
    const cur = ref.current;
    if (!file || cur.status === "streaming" || cur.status === "analyzing") return;
    if (file.size > UPLOAD_MAX) {
      patch({ uploadMsg: { err: true, text: `${file.name} is larger than 2 MB. Please use a smaller file.` } });
      return;
    }
    try {
      const text = await file.text();
      const events = parseUpload(text, file.name);
      if (!events.length) throw new Error("no log lines found");
      start("upload", events, { name: file.name, events }, { err: false, text: `${file.name}: ${events.length.toLocaleString("en-US")} lines` });
    } catch (err) {
      patch({ uploadMsg: { err: true, text: `We could not read ${file.name}. Please use a web server access log (up to 2 MB).` } });
      audit("system", "Upload rejected", `${file.name}: ${(err as Error).message}`);
    }
  }, [audit, patch, start]);

  const reset = useCallback(() => {
    clearTimers();
    streamGen.current = {};
    runId.current++;
    setS((prev) => ({ ...prev, ...initialRun }));
  }, []);

  // ---------- settings ----------
  const setAutoProtect = useCallback((on: boolean) => {
    patch({ autoProtect: on });
    audit("analyst", on ? "Auto-protect on" : "Auto-protect off");
  }, [audit, patch]);

  const unlock = useCallback(async (pass: string, quiet = false) => {
    if (!pass) return;
    patch({ owner: "checking" });
    try {
      const ok = await checkOwner(pass);
      patch({ owner: ok ? "on" : "wrong", ownerPass: ok ? pass : "" });
      try {
        if (ok) sessionStorage.setItem(PASS_KEY, pass); else sessionStorage.removeItem(PASS_KEY);
      } catch { /* storage blocked: memory only */ }
      if (!quiet || ok) audit("analyst", ok ? "Owner mode on" : "Owner password rejected");
      if (quiet && !ok) patch({ owner: "off" });
    } catch {
      patch({ owner: "error" });
    }
  }, [audit, patch]);

  const lock = useCallback(() => {
    patch({ owner: "off", ownerPass: "" });
    try { sessionStorage.removeItem(PASS_KEY); } catch { /* ignore */ }
    audit("analyst", "Owner mode off");
  }, [audit, patch]);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = sessionStorage.getItem(PASS_KEY); } catch { /* ignore */ }
    if (saved) void unlock(saved, true);
  }, [unlock]);

  // Advanced view: remembered in this browser; ?advanced=1 turns it on.
  const setAdvanced = useCallback((on: boolean) => {
    patch({ advanced: on });
    try { localStorage.setItem(ADV_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  }, [patch]);
  useEffect(() => {
    let on = new URLSearchParams(location.search).get("advanced") === "1";
    try { on = on || localStorage.getItem(ADV_KEY) === "1"; } catch { /* ignore */ }
    if (on) patch({ advanced: true });
  }, [patch]);

  /** Owner only: email the alert for the current result now (for a demo or a check of the setup). */
  const sendTestEmail = useCallback(async () => {
    const cur = ref.current;
    if (cur.owner !== "on" || !cur.events || !cur.response?.chains.length || cur.testMail === "sending") return;
    const id = runId.current;
    patch({ testMail: "sending" });
    let result: AlertStatus;
    try {
      const res = await analyze(cur.scenario, cur.events, { pass: cur.ownerPass, autoProtect: cur.autoProtect, testAlert: true });
      result = res.alert ?? { status: "failed", reason: "The server did not answer about the email." };
    } catch {
      result = { status: "failed", reason: "The email request did not reach the server." };
    }
    if (id !== runId.current) return;
    patch({ testMail: result });
    audit("analyst", `Test email: ${result.status}`, result.to ?? result.reason);
  }, [audit, patch]);

  // ---------- technical details actions ----------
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
    download(name, md, "text/markdown");
    audit("analyst", "Downloaded incident report", name);
  }, [audit]);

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
    download("access.log", text, "text/plain");
    audit("analyst", "Downloaded sample access.log", `${text.split("\n").filter(Boolean).length.toLocaleString("en-US")} lines`);
  }, [audit]);

  const setMode = useCallback((mode: FeedMode) => patch({ mode }), [patch]);
  const toggleStep = useCallback((key: string) => patch((p) => ({
    expanded: p.expanded.includes(key) ? p.expanded.filter((k) => k !== key) : [...p.expanded, key],
  })), [patch]);

  const getState = useCallback(() => ref.current, []);
  const blockedCount = Object.values(s.blocks).reduce((n, b) => n + b.count, 0);

  return {
    s, busy, blockedCount, getState, audit, check, takeFile, reset, block, unblock,
    setAutoProtect, setAdvanced, sendTestEmail, unlock, lock, copy, copyBrief, downloadReport, downloadSample, setMode, toggleStep,
  };
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type Incident = ReturnType<typeof useIncident>;
