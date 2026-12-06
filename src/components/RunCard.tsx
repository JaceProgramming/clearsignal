"use client";
// Round 3.1 start: one headline, one primary button, one "More options" link.
import { useRef, useState } from "react";
import type { Incident } from "@/state/useIncident";

export function RunCard({ inc, drag }: { inc: Incident; drag: boolean }) {
  const { s } = inc;
  const fileRef = useRef<HTMLInputElement>(null);
  const [more, setMore] = useState(false);
  const msg = s.uploadMsg?.err ? s.uploadMsg.text : s.error;
  return (
    <section className={"run" + (drag ? " drag" : "")} aria-label="Check my logs">
      <h1>Are we under attack?</h1>
      <button type="button" className="btn-1" onClick={() => inc.check("sample")}>Check my logs</button>
      {more ? (
        <div className="run-more">
          <button type="button" className="link" onClick={() => fileRef.current?.click()}>Use my own log file</button>
          <button type="button" className="link" onClick={() => inc.check("quiet")}>Try a quiet day</button>
        </div>
      ) : (
        <button type="button" className="link quiet" aria-expanded={false} onClick={() => setMore(true)}>More options</button>
      )}
      {drag ? <p className="run-drop">Drop the file to check it</p> : null}
      <input ref={fileRef} type="file" hidden accept=".log,.txt,.json,.csv,application/json,text/csv,text/plain"
        onChange={(e) => { void inc.takeFile(e.target.files?.[0]); e.target.value = ""; }} />
      {msg ? <p className="run-err" role="alert">{msg}</p> : null}
    </section>
  );
}
