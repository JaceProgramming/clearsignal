"use client";
// Round 3.1 header: product name, one Settings button (Auto-protect + owner sign-in), Check again after a result.
import { useEffect, useId, useRef, useState } from "react";
import type { Incident } from "@/state/useIncident";

export function Header({ inc, done }: { inc: Incident; done: boolean }) {
  const { s } = inc;
  const [open, setOpen] = useState(false);
  const [pass, setPass] = useState("");
  const passId = useId();
  const popId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const on = s.owner === "on";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("pointerdown", onDown);
    addEventListener("keydown", onKey);
    return () => { removeEventListener("pointerdown", onDown); removeEventListener("keydown", onKey); };
  }, [open]);

  const msg = s.owner === "on" ? "Owner mode is on. Live AI and email alerts."
    : s.owner === "wrong" ? "Wrong password."
    : s.owner === "checking" ? "Checking…"
    : s.owner === "error" ? "Could not check. Please try again."
    : "Sign in for live AI and email alerts.";

  return (
    <header className="hdr">
      <div className="hdr-brand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12h4l2-6 3 12 3-9 2 3h6" stroke="var(--color-ai)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>Signal in the Noise</b>
      </div>
      <div className="hdr-tools" ref={wrap}>
        {done ? <button type="button" className="btn-2 small" onClick={() => inc.check("sample")}>Check again</button> : null}
        <button type="button" className="btn-2 small" aria-expanded={open} aria-controls={popId} onClick={() => setOpen(!open)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          Settings
        </button>
        {open ? (
          <div id={popId} className="pop" role="group" aria-label="Settings">
            <button type="button" role="switch" aria-checked={s.autoProtect} className="switch" onClick={() => inc.setAutoProtect(!s.autoProtect)}>
              <span className="switch-track" aria-hidden="true"><span className="switch-dot" /></span>
              <span className="switch-text"><b>Auto-protect</b> <span>{s.autoProtect ? "On. Serious attacks are blocked for you." : "Off. You approve every block."}</span></span>
            </button>
            <button type="button" role="switch" aria-checked={s.advanced} className="switch" onClick={() => inc.setAdvanced(!s.advanced)}>
              <span className="switch-track" aria-hidden="true"><span className="switch-dot" /></span>
              <span className="switch-text"><b>Advanced view</b> <span>{s.advanced ? "On. Rules, AI details and raw logs." : "Off. Simple view."}</span></span>
            </button>
            <hr />
            <div className="pop-links">
              <button type="button" className="link" disabled={inc.busy} onClick={() => { setOpen(false); fileRef.current?.click(); }}>Use my own log file</button>
              <button type="button" className="link" disabled={inc.busy} onClick={() => { setOpen(false); inc.check("quiet"); }}>Try a quiet day</button>
            </div>
            <hr />
            {on ? (
              <div className="owner-row">
                <p className="owner-msg ok" role="status">{msg}</p>
                <button type="button" className="btn-2 small" onClick={() => { inc.lock(); setPass(""); }}>Sign out</button>
              </div>
            ) : (
              <form className="owner-row" onSubmit={(e) => { e.preventDefault(); void inc.unlock(pass); }}>
                <label htmlFor={passId} className="owner-label">Owner password</label>
                <div className="owner-input">
                  <input id={passId} type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
                  <button type="submit" className="btn-2 small" disabled={!pass || s.owner === "checking"}>Sign in</button>
                </div>
                <p className={"owner-msg" + (s.owner === "wrong" || s.owner === "error" ? " err" : "")} role="status">{msg}</p>
              </form>
            )}
          </div>
        ) : null}
        <input ref={fileRef} type="file" hidden accept=".log,.txt,.json,.csv,application/json,text/csv,text/plain"
          onChange={(e) => { void inc.takeFile(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </header>
  );
}
