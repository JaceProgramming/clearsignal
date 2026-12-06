"use client";
import { useEffect, useRef, useState } from "react";
import type { ScenarioId } from "@/types";
import type { Incident } from "@/state/useIncident";
import type { Demo } from "@/state/useDemo";
import { fmtN, ktok, ms, usd } from "./format";

const SCENARIOS: { id: Exclude<ScenarioId, "upload">; label: string }[] = [
  { id: "cred-stuffing", label: "Cred Stuffing → Exfil" },
  { id: "api-key-abuse", label: "API Key → PrivEsc" },
  { id: "normal", label: "Normal Traffic" },
];
const DONE = ["active-breach", "contained", "all-clear"];

export function TopBar({ inc, demo }: { inc: Incident; demo: Demo }) {
  const { s, busy } = inc;
  const fileRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const ran = s.shown > 0 && !busy;
  const simLabel = s.status === "streaming" ? "Replaying…" : s.status === "analyzing" ? "Analyzing…"
    : ran ? "↻ Replay" : s.scenario === "normal" ? "▶ Run Stress Test" : "▶ Simulate Attack";
  const up = s.upload;
  return (
    <header className="topbar">
      <div className="brand-col">
        <div className="brand">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12h4l2-6 3 12 3-9 2 3h6" stroke="var(--color-signal)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <b>Signal in the Noise</b><span>· SOC-in-a-box for lean teams</span>
          <button className="reset play" title="Autoplay the demo path; any click stops it" onClick={() => (demo.running ? demo.dismiss() : void demo.play())}>{demo.running ? "■ Stop demo" : "▶ Play demo"}</button>
          <button className="reset" style={{ marginLeft: 0 }} title="Reset to idle" onClick={() => { demo.dismiss(); inc.reset(); }}>↺ Reset</button>
        </div>
        <div className="seg" role="radiogroup" aria-label="Scenario">
          {SCENARIOS.map((sc) => (
            <button key={sc.id} role="radio" aria-checked={s.scenario === sc.id} disabled={busy} onClick={() => inc.selectScenario(sc.id)}>{sc.label}</button>
          ))}
          <button
            className={"upload" + (drag ? " drag" : "")} role="radio" aria-checked={s.scenario === "upload"} disabled={busy}
            title={s.uploadMsg?.text ?? "Nginx/Apache access log (.log/.txt), JSON array of LogEvent or CSV, max 2 MB"}
            style={s.uploadMsg?.err ? { color: "var(--color-breach)" } : undefined}
            onClick={() => (up && s.scenario !== "upload" ? inc.selectScenario("upload") : fileRef.current?.click())}
            onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDrag(false); }}
            onDrop={(e) => { e.preventDefault(); setDrag(false); void inc.takeFile(e.dataTransfer.files[0]); }}
          >
            {up ? `⇪ ${up.name.length > 14 ? up.name.slice(0, 13) + "…" : up.name}` : "⇪ Upload…"}
          </button>
          <button className="sample" disabled={busy} onClick={inc.downloadSample}
            title="Download scenario A as an Nginx combined access.log, then upload it. Rules correlate on user or API key, so plain IP-only logs mostly end all-clear.">⇩ Sample access.log</button>
        </div>
        <input ref={fileRef} type="file" accept=".json,.csv,.log,.txt,application/json,text/csv,text/plain" hidden
          onChange={(e) => { void inc.takeFile(e.target.files?.[0]); e.target.value = ""; }} />
        {s.uploadMsg?.err || s.error ? <div className="upload-msg err">{s.uploadMsg?.err ? s.uploadMsg.text : s.error}</div> : null}
      </div>
      <div className="sim-col">
        <button className="btn-sim" disabled={busy || (s.scenario === "upload" && !up)} onClick={inc.simulate}>{simLabel}</button>
      </div>
      <Funnel inc={inc} />
      <EconomicsBadge inc={inc} />
    </header>
  );
}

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

function Funnel({ inc }: { inc: Incident }) {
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

function EconomicsBadge({ inc }: { inc: Incident }) {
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
