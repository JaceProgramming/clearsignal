"use client";
// Round 3 run card: one question, one primary button, a drop line, a quiet-day link.
import { useRef } from "react";
import type { Incident } from "@/state/useIncident";

export function RunCard({ inc, compact, drag }: { inc: Incident; compact: boolean; drag: boolean }) {
  const { s } = inc;
  const fileRef = useRef<HTMLInputElement>(null);
  const msg = s.uploadMsg?.err ? s.uploadMsg.text : s.error;
  const pick = (
    <input ref={fileRef} type="file" hidden accept=".log,.txt,.json,.csv,application/json,text/csv,text/plain"
      onChange={(e) => { void inc.takeFile(e.target.files?.[0]); e.target.value = ""; }} />
  );
  if (compact) {
    return (
      <section className={"run compact" + (drag ? " drag" : "")} aria-label="Check again">
        <button type="button" className="btn-2" onClick={() => inc.check("sample")}>Check again</button>
        <button type="button" className="link" onClick={() => fileRef.current?.click()}>Check my own log file</button>
        <button type="button" className="link" onClick={() => inc.check("quiet")}>Try a quiet day</button>
        {pick}
        {msg ? <p className="run-err" role="alert">{msg}</p> : null}
      </section>
    );
  }
  return (
    <section className={"run" + (drag ? " drag" : "")} aria-label="Check my logs">
      <h1>Is anything attacking us right now?</h1>
      <button type="button" className="btn-1" onClick={() => inc.check("sample")}>Check my logs</button>
      <p className="run-drop">
        or <button type="button" className="link" onClick={() => fileRef.current?.click()}>drop your own log file</button> anywhere on this page
      </p>
      <button type="button" className="link" onClick={() => inc.check("quiet")}>Try a quiet day</button>
      {pick}
      {msg ? <p className="run-err" role="alert">{msg}</p> : null}
    </section>
  );
}
