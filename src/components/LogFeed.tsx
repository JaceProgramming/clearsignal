"use client";
import type { LogEvent } from "@/types";
import type { FeedEvent, Incident } from "@/state/useIncident";
import { fmtN, hhmmss } from "./format";

const FEED_CAP = 150;
type Variant = "blocked" | "attacker" | "signal" | "noise";

export function LogFeed({ inc }: { inc: Incident }) {
  const { s } = inc;
  const resp = s.response;
  const flagged = new Set(resp?.hits.flatMap((h) => h.eventIds) ?? []);
  const attackerIps = new Set(resp?.chains.flatMap((c) => c.entities.ips) ?? []);
  const highlighted = new Set<string>();
  resp?.chains.forEach((c) => c.steps.forEach((st) => { if (s.expanded.includes(`${c.id}:${st.index}`)) st.eventIds.forEach((i) => highlighted.add(i)); }));

  const variant = (e: FeedEvent): Variant => {
    if (e.blocked) return "blocked";
    if (e.pivot) return "attacker";
    if (s.classify === "full" && attackerIps.has(e.ip)) return "attacker";
    if (s.classify !== "none" && flagged.has(e.id)) return "signal";
    return "noise";
  };

  const total = (s.events ? s.shown : 0) + s.extra.length;
  const chainIps = resp?.chains.flatMap((c) => c.entities.ips) ?? [];

  let body: React.ReactNode;
  if (!s.events) {
    const verb = s.scenario === "normal" ? "Run Stress Test" : "Simulate Attack";
    body = <div className="empty"><div className="glyph">≋</div><div>Press <b>{verb}</b> to replay the selected logs</div></div>;
  } else {
    const all: FeedEvent[] = (s.events.slice(0, s.shown) as FeedEvent[]).concat(s.extra);
    let rows: FeedEvent[];
    if (s.mode === "signal") rows = all.filter((e) => variant(e) !== "noise").reverse().slice(0, FEED_CAP);
    else rows = all.slice(-FEED_CAP).reverse();
    if (!rows.length && s.mode === "signal") {
      body = <div className="empty"><div className="glyph">✓</div><div>{s.classify === "none" ? "Signal view fills in after Stage 1 runs" : "No suspicious events"}</div></div>;
    } else {
      const slow = s.status === "contained";
      body = rows.map((e) => <Row key={e.id} e={e} v={variant(e)} hl={highlighted.has(e.id)} anim={slow} />);
    }
  }

  return (
    <section className="panel" aria-label="Log stream">
      <div className="panel-head">
        <div style={{ display: "flex", alignItems: "center", gap: ".5rem", minWidth: 0 }}>
          <span className="label" style={{ whiteSpace: "nowrap" }}>Log stream</span>
          <span className="mono faint" style={{ fontSize: ".75rem" }}>{fmtN(total)}</span>
          {s.status === "contained" && chainIps.length ? (
            <span className="follow">{chainIps.length > 1 ? `Following ${chainIps.length} attacker IPs` : `Following ${chainIps[0]}`}</span>
          ) : null}
        </div>
        <div className="seg small" role="radiogroup" aria-label="Feed view">
          <button role="radio" aria-checked={s.mode === "raw"} onClick={() => inc.setMode("raw")}>Raw</button>
          <button role="radio" aria-checked={s.mode === "signal"} onClick={() => inc.setMode("signal")}>Signal</button>
        </div>
      </div>
      <div className="feed-cols"><span>time</span><span>ip</span><span>request</span><span>status</span></div>
      <div className="panel-body">{body}</div>
    </section>
  );
}

function Row({ e, v, hl, anim }: { e: LogEvent; v: Variant; hl: boolean; anim: boolean }) {
  let chip: React.ReactNode = <span>{e.status}</span>;
  if (v === "attacker") chip = <span className="chip breach">{e.status}{e.status === 200 ? " OK" : ""}</span>;
  else if (v === "blocked") chip = <span className="chip contained">403 BLOCKED</span>;
  else if (v === "signal") chip = <span className="chip signal">{e.status}</span>;
  const cls = `row ${v}${hl ? " highlighted" : ""}${anim ? (v === "blocked" ? " animate-blocked-flash" : " animate-row-in") : ""}`;
  return (
    <div className={cls} title={`${e.method} ${e.path}${e.user ? " user=" + e.user : ""}${e.apiKey ? " key=" + e.apiKey : ""}`}>
      <span>{hhmmss(e.ts)}</span><span>{e.ip}</span><span><span className="m">{e.method}</span> {e.path}</span>{chip}
    </div>
  );
}
