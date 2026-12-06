"use client";
// Round 3 header: product name, Auto-protect switch, owner lock. Nothing else.
import { useId, useState } from "react";
import type { Incident } from "@/state/useIncident";

export function Header({ inc }: { inc: Incident }) {
  const { s } = inc;
  const [open, setOpen] = useState(false);
  const [pass, setPass] = useState("");
  const passId = useId();
  const on = s.owner === "on";
  const msg = s.owner === "on" ? "Owner mode on: live AI and email alerts"
    : s.owner === "wrong" ? "Wrong password"
    : s.owner === "checking" ? "Checking…"
    : s.owner === "error" ? "Could not check the password. Please try again."
    : "Without the password you see the public demo: saved AI answers, no emails.";

  return (
    <header className="hdr">
      <div className="hdr-row">
        <div className="hdr-brand">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12h4l2-6 3 12 3-9 2 3h6" stroke="var(--color-signal)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <b>Signal in the Noise</b>
        </div>
        <div className="hdr-tools">
          <button type="button" role="switch" aria-checked={s.autoProtect} className="switch" onClick={() => inc.setAutoProtect(!s.autoProtect)}>
            <span className="switch-track" aria-hidden="true"><span className="switch-dot" /></span>
            <span>Auto-protect {s.autoProtect ? "on" : "off"}</span>
          </button>
          <button type="button" className={"lock" + (on ? " on" : "")} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span aria-hidden="true">{on ? "🔓" : "🔒"}</span> {on ? "Owner" : "Owner login"}
          </button>
        </div>
      </div>
      {open ? (
        <div className="owner">
          {on ? (
            <div className="owner-row">
              <p className="owner-msg ok" role="status">{msg}</p>
              <button type="button" className="btn-2" onClick={() => { inc.lock(); setPass(""); }}>Lock</button>
            </div>
          ) : (
            <form className="owner-row" onSubmit={(e) => { e.preventDefault(); void inc.unlock(pass); }}>
              <label htmlFor={passId} className="owner-label">Owner password</label>
              <input id={passId} type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
              <button type="submit" className="btn-2" disabled={!pass || s.owner === "checking"}>Unlock</button>
              <p className={"owner-msg" + (s.owner === "wrong" || s.owner === "error" ? " err" : "")} role="status">{msg}</p>
            </form>
          )}
        </div>
      ) : null}
    </header>
  );
}
