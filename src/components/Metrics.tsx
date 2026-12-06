"use client";
// Technical details: Stage 1 funnel + timings and the economics badge (reused from the Round 2 top bar).
import { useEffect, useState } from "react";
import type { Incident } from "@/state/useIncident";
import { fmtN, ktok, ms, usd } from "./format";

const DONE = ["active-breach", "contained", "all-clear"];

function useCountUp(to: number | null, run: boolean, dur = 600) {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    if (to === null) { setV(null); return; }
    if (!run) { setV(to); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      setV(Math.round(to * k));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, run, dur]);
  return v;
}

export function Funnel({ inc }: { inc: Incident }) {
  const { s } = inc;
  const st = s.response?.stats;
  const classified = s.classify !== "none" && st;
  const flagged = useCountUp(classified ? st.flagged : null, s.status === "analyzing");
  const total = s.events?.length ?? 0;
  const benign = st ? st.chains === 0 : false;
  const done = DONE.includes(s.status);
  let chainLabel = "Attack chains", chainCls = "";
  if (s.status === "active-breach") { chainLabel = st && st.chains > 1 ? "Active chains" : "Active chain"; chainCls = "t-breach"; }
  if (s.status === "contained") { chainLabel = "Contained"; chainCls = "t-contained"; }
  if (s.status === "all-clear") { chainLabel = "Chains"; chainCls = "t-contained"; }
  const empty = !s.events;
  const a = s.response?.assessments[0];
  const stage2 = s.response?.assessments.reduce((m, x) => Math.max(m, x.stage2Ms), 0) ?? 0;

  let barW = "0%", barBg = "var(--color-noise)";
  if (!empty && !classified) barW = (s.shown / Math.max(total, 1)) * 100 + "%";
  if (classified) { barW = Math.max((st.flagged / st.raw) * 100, 1.5) + "%"; barBg = benign ? "var(--color-contained)" : "var(--color-signal)"; }

  const s1 = <>Stage 1: <b>{ms(s.stage1Ms)} ms</b></>;
  let time: React.ReactNode = " ";
  if (s.status === "streaming") time = "Replaying…";
  else if (classified && s.status === "analyzing") time = benign ? <>{s1} → Stage 2: <span className="faint">skipped (no chains)</span></> : <>{s1} → Stage 2: <span className="t-ai">…</span></>;
  else if (classified && done) time = benign ? <>{s1} → Stage 2: <span className="faint">skipped, AI not called</span></>
    : <>{s1} → Stage 2: <b className="t-ai">{ms(stage2)} ms</b> · {a?.source === "live" ? "live" : "cached"}</>;

  return (
    <div className="funnel">
      <div className="funnel-row">
        <div><div className="label">Raw logs</div><div className="funnel-num">{empty ? "—" : fmtN(classified ? st.raw : s.shown)}</div></div>
        <div className="funnel-arrow">→</div>
        <div><div className="label">Flagged</div><div className="funnel-num t-signal">{flagged === null ? "—" : fmtN(flagged)}</div></div>
        <div className="funnel-arrow">→</div>
        <div><div className={"label " + chainCls}>{chainLabel}</div><div className={"funnel-num " + chainCls}>{classified && (done || benign) ? fmtN(st.chains) : classified ? "…" : "—"}</div></div>
      </div>
      <div className="funnel-bar-row">
        <div className="funnel-track"><div className="funnel-bar" style={{ width: barW, background: barBg }} /></div>
        <span className="mono faint" style={{ fontSize: ".75rem", whiteSpace: "nowrap" }}>{classified ? `${st.droppedPct.toFixed(1)}% dropped` : ""}</span>
      </div>
      <div className="funnel-time">{time}</div>
    </div>
  );
}

export function EconomicsBadge({ inc }: { inc: Incident }) {
  const { s } = inc;
  const e = s.response?.economics;
  if (!e || !DONE.includes(s.status)) return null;
  const { withoutFilter: wo, withFilter: wi, pricingNote } = e;
  const note = `${pricingNote}. Latency est.: ~${wo.estSeconds.toFixed(1)} s without filter vs ~${wi.estSeconds.toFixed(1)} s with.`;
  return (
    <div className="econ">
      <div className="econ-head"><span>Noise-Shield economics</span><span title={note}>est. ⓘ</span></div>
      <div className="econ-ratio">{wi.estTokens === 0 ? "AI not called · 0 tokens"
        : `~${Math.round(wo.estTokens / wi.estTokens)}× fewer tokens · ~${Math.round(wo.estUsd / wi.estUsd)}× cheaper`}</div>
      <div className="econ-row without">All {fmtN(wo.events)} logs → AI · {ktok(wo.estTokens)} tok · {usd(wo.estUsd)}</div>
      <div className="econ-row with">Rules first: {fmtN(wi.events)} events → AI · {ktok(wi.estTokens)} tok · {usd(wi.estUsd)}</div>
    </div>
  );
}
