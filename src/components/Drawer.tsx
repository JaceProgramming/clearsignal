"use client";
import { useState } from "react";
import type { Incident } from "@/state/useIncident";
import { fmtN, wallClock } from "./format";

export function Drawer({ inc }: { inc: Incident }) {
  const { s } = inc;
  let body: React.ReactNode;
  if (s.status === "idle" || s.status === "streaming" || s.status === "analyzing") {
    body = <div className="hint">Fix-it rules appear here once an attack is found.</div>;
  } else if (s.status === "all-clear") {
    body = <><div className="hint" style={{ color: "var(--color-ink-muted)" }}>No action needed. Nothing was sent to the AI.</div><AuditLog inc={inc} /></>;
  } else {
    body = (
      <>
        {inc.blockedCount ? <div className="blocked-box"><span>Blocked requests (demo)</span><b>{fmtN(inc.blockedCount)}</b></div> : null}
        {s.plans.map((p) => (
          <div key={p.chainId} style={{ display: "flex", flexDirection: "column", gap: ".75rem" }}>
            {s.plans.length > 1 ? <div className="label">{p.chainId}</div> : null}
            <CodeBlock inc={inc} label="Nginx block rule" copyLabel="Nginx rule" code={p.nginxRule} />
            <CodeBlock inc={inc} label="WAF rule (Cloudflare)" copyLabel="WAF rule" code={p.wafRule} />
            <CodeBlock inc={inc} label="Revoke access" copyLabel="revoke commands" code={p.revokeCommands.join("\n")} />
          </div>
        ))}
        <div className="report-row">
          <button className="btn-report" onClick={inc.downloadReport}>⇩ Download report (.md)</button>
          <CopySummary inc={inc} />
        </div>
        <AuditLog inc={inc} />
      </>
    );
  }
  return (
    <section className="panel" aria-label="Remediation">
      <div className="panel-head"><span className="label">Remediation and audit log</span></div>
      <div className="panel-body drawer-body">{body}</div>
    </section>
  );
}

function CodeBlock({ inc, label, copyLabel, code }: { inc: Incident; label: string; copyLabel: string; code: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  if (!code) return null;
  return (
    <div>
      <div className="code-head">
        <span className="label">{label}</span>
        <button className="copy" onClick={async () => {
          const ok = await inc.copy(copyLabel, code);
          setState(ok ? "ok" : "fail");
          setTimeout(() => setState("idle"), 1500);
        }}>{state === "ok" ? "Copied ✓" : state === "fail" ? "Select text" : "Copy"}</button>
      </div>
      <pre className="code">{code}</pre>
    </div>
  );
}

function AuditLog({ inc }: { inc: Incident }) {
  return (
    <div>
      <div className="label" style={{ marginBottom: ".25rem" }}>Audit log</div>
      <ol className="audit">
        {inc.s.audit.map((e, i) => (
          <li key={inc.s.audit.length - i}>
            <span className="faint">{wallClock(e.ts)}</span>
            <span className={"actor " + e.actor}>{e.actor}</span>
            <span className="act">{e.action}{e.detail ? <> <span className="faint">{e.detail}</span></> : null}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function CopySummary({ inc }: { inc: Incident }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  return (
    <button className="btn-report" title="Five plain-text lines for Slack or KakaoTalk" onClick={async () => {
      const ok = await inc.copyBrief();
      setState(ok ? "ok" : "fail");
      setTimeout(() => setState("idle"), 1500);
    }}>{state === "ok" ? "Copied ✓" : state === "fail" ? "Clipboard blocked" : "⧉ Copy summary"}</button>
  );
}
