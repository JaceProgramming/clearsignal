"use client";
import { useState } from "react";
import type { IncidentStatus } from "@/types";
import type { Incident } from "@/state/useIncident";
import { fmtN, wallClock } from "./format";

const BADGE: Record<IncidentStatus, [string, string]> = {
  idle: ["○", "Standby"], streaming: ["spin", "Ingesting"], analyzing: ["spin", "Analyzing"],
  "active-breach": ["⚠", "Active breach"], contained: ["✓", "Contained"], "all-clear": ["✓", "All clear"],
};

export function Drawer({ inc }: { inc: Incident }) {
  const { s } = inc;
  const [icon, text] = BADGE[s.status];
  const n = s.response?.chains.length ?? 0;
  const showBtn = s.status === "active-breach" || s.status === "contained" || (s.status === "analyzing" && n > 0);
  const btnCls = s.status === "active-breach" ? "ready" : s.status === "contained" ? "done" : "off";
  const btnText = s.status === "contained" ? "Contained ✓" : s.containing ? "Containing…" : n > 1 ? `Contain ${n} Threats` : "Contain Threat";

  let body: React.ReactNode;
  if (s.status === "idle" || s.status === "streaming" || s.status === "analyzing") {
    body = <div className="hint">Response actions unlock when a chain is detected.</div>;
  } else if (s.status === "all-clear") {
    body = <><div className="hint" style={{ color: "var(--color-ink-muted)" }}>No action needed. Nothing was sent to the AI.</div><AuditLog inc={inc} /></>;
  } else {
    const ips = s.plans.flatMap((p) => p.attackerIps);
    body = (
      <>
        {s.status === "contained" ? <div className="blocked-box"><span>Blocked requests</span><b>{fmtN(s.blockedCount)}</b></div> : null}
        {s.plans.map((p) => (
          <div key={p.chainId} style={{ display: "flex", flexDirection: "column", gap: ".75rem" }}>
            {s.plans.length > 1 ? <div className="label">{p.chainId}</div> : null}
            <CodeBlock inc={inc} label="Nginx block rule" copyLabel="Nginx rule" code={p.nginxRule} />
            <CodeBlock inc={inc} label="WAF rule (Cloudflare)" copyLabel="WAF rule" code={p.wafRule} />
            <CodeBlock inc={inc} label="Revoke access" copyLabel="revoke commands" code={p.revokeCommands.join("\n")} />
          </div>
        ))}
        {!s.plans.length && ips.length === 0 ? <div className="hint">Building remediation plan…</div> : null}
        <div className="report-row">
          <button className="btn-report" onClick={inc.downloadReport}>⇩ Download report (.md)</button>
          <CopySummary inc={inc} />
        </div>
        <AuditLog inc={inc} />
      </>
    );
  }

  return (
    <aside className="panel" aria-label="Containment">
      <div className="panel-head"><span className="label">Containment</span></div>
      <div className="drawer-top">
        <div className={"badge " + s.status} role="status" aria-live="polite">
          {icon === "spin" ? <span className="spinner" /> : <span>{icon}</span>}<span>{text}</span>
        </div>
        {showBtn ? (
          <button className={"btn-contain " + btnCls} disabled={s.status !== "active-breach" || s.containing} onClick={() => inc.contain()}>{btnText}</button>
        ) : null}
        {inc.canPivot || s.pivoting ? (
          <button className="btn-pivot" disabled={s.pivoting} onClick={inc.pivot}
            title="Simulation: the attacker retries credential stuffing from a fresh IP in the same range">
            {s.pivoting ? "◌ Attacker probing from a new IP…" : "⇄ Attacker switches IP"}
          </button>
        ) : null}
      </div>
      <div className="panel-body drawer-body">{body}</div>
    </aside>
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
