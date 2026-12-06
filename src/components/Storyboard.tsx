"use client";
import type { AiAssessment, AttackChain, LogEvent } from "@/types";
import type { Incident } from "@/state/useIncident";
import { fmtN, hhmmss, ms, wallClock } from "./format";
import { MitreStrip } from "./MitreStrip";
import { explain, RULE_CONDITION } from "@/state/source";

// Decoys from DETECTION §4 that the all-clear panel lists (labels, not computed figures).
const DECOYS = ["Office NAT typo failures", "Forgotten password retries", "Travelling user, new IP", "Real admin role change", "Big legit export", "CI key on two IPs", "Nightly cron burst", "Crawler 404s"];

export function Storyboard({ inc }: { inc: Incident }) {
  const { s } = inc;
  const resp = s.response;
  const showTag = resp && resp.assessments.length > 0 && (s.status === "active-breach" || s.status === "contained");
  const a0 = resp?.assessments[0];
  const stage2 = resp?.assessments.reduce((m, x) => Math.max(m, x.stage2Ms), 0) ?? 0;

  let body: React.ReactNode;
  if (s.status === "idle" || s.status === "streaming" || !resp) {
    body = (
      <div className="empty">
        <div className="ghost-chain"><i />→<i />→<i /></div>
        <div style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--color-ink)" }}>No chains yet</div>
        <div style={{ maxWidth: "24rem", fontSize: ".875rem" }}>Correlated attack steps appear here as a story, one card per step.</div>
      </div>
    );
  } else if (s.status === "analyzing") {
    const n = resp.stats.chains;
    body = (
      <div className="story">
        <div className="skel" style={{ height: "7rem" }} /><div className="skel" style={{ height: "5rem" }} /><div className="skel" style={{ height: "5rem" }} />
        <div className="mono t-ai" style={{ textAlign: "center", fontSize: ".875rem" }}>
          {n ? `Stage 1 found ${fmtN(n)} chain${n === 1 ? "" : "s"} · asking Stage 2 for impact…` : "Stage 1 found no chains · Stage 2 not needed"}
        </div>
      </div>
    );
  } else if (s.status === "all-clear") {
    const st = resp.stats;
    body = (
      <div className="story" style={{ height: "100%" }}>
        <div className="allclear animate-card-in">
          <svg width="72" height="72" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3z" stroke="var(--color-contained)" strokeWidth="2" /><path d="M8 12l3 3 5-6" stroke="var(--color-contained)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <h2>All clear</h2>
          <div className="big">{fmtN(st.raw)} events analysed · {fmtN(st.flagged)} flagged · {fmtN(st.chains)} chains</div>
          {s.scenario === "normal" ? (
            <>
              <div style={{ fontSize: "1.125rem" }} className="muted"><b className="t-contained">{fmtN(st.chains)} false positives</b> on 100% normal traffic</div>
              <div className="label" style={{ marginTop: ".25rem" }}>Decoys that stayed silent</div>
              <div className="decoys">{DECOYS.map((d) => <span key={d}>{d}</span>)}</div>
            </>
          ) : null}
          <div className="pill">AI not called · {resp.economics.withFilter.estUsd === 0 ? "$0" : "$" + resp.economics.withFilter.estUsd.toFixed(4)} est.</div>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="story">
        {s.pivotBanner && s.status === "active-breach" ? (
          <div className="pivot-banner" role="alert"><span aria-hidden="true">⚠</span> <b>{s.pivotBanner}</b></div>
        ) : null}
        {resp.chains.map((c, ci) => (
          <ChainView key={c.id} chain={c} n={ci + 1} assessment={resp.assessments.find((a) => a.chainId === c.id)} inc={inc} />
        ))}
      </div>
    );
  }

  return (
    <section className="panel" aria-label="Attack storyboard">
      <div className="panel-head">
        <span className="label">Attack storyboard</span>
        {showTag && a0 ? (
          <span className={"ai-tag " + a0.source}>● {a0.source === "cache" ? "cached" : "live · " + (a0.model ?? "")} · {ms(stage2)} ms</span>
        ) : null}
      </div>
      {resp && resp.assessments.length > 0 && (s.status === "active-breach" || s.status === "contained") ? (
        <MitreStrip assessments={resp.assessments} />
      ) : null}
      <div className="panel-body">{body}</div>
    </section>
  );
}

function ChainView({ chain: c, n, assessment: a, inc }: { chain: AttackChain; n: number; assessment?: AiAssessment; inc: Incident }) {
  const { s } = inc;
  const contained = s.status === "contained";
  const risk = a?.riskScore ?? 0;
  const deg = risk >= 70 ? "var(--color-breach)" : risk >= 40 ? "var(--color-signal)" : "var(--color-ink-muted)";
  const ents = [
    ...c.entities.ips.slice(0, 1),
    ...(c.entities.ips.length > 1 ? [`+${c.entities.ips.length - 1} IPs`] : []),
    ...c.entities.users, ...c.entities.apiKeys,
  ];
  const byId = new Map<string, LogEvent>((s.events ?? []).map((e) => [e.id, e]));
  return (
    <div className={"chain" + (contained ? " contained" : "")}>
      <div className="card chain-head animate-card-in">
        {contained && s.containedAt ? <div className="stamp">Contained {wallClock(s.containedAt)}</div> : null}
        <div className="chain-top">
          {a ? (
            <div className="dial" style={{ background: `conic-gradient(${deg} ${risk}%, var(--color-line) 0)` }}>
              <div><div><b className="num">{risk}</b><small>risk</small></div></div>
            </div>
          ) : null}
          <div style={{ minWidth: 0 }}>
            <div className="label">Chain {n} · {c.steps.length} step{c.steps.length === 1 ? "" : "s"} · {ents.join(" · ")}</div>
            <div className="chain-title">{chainTitle(c)}{s.pivotBanner || c.steps.slice(1).some((x) => x.rule === c.steps[0]?.rule) ? <span className="pivot-chip">+ pivot</span> : null}</div>
            {a ? <div className="chips">{a.mitre.map((m) => <span key={m.id} className="mitre" title={m.tactic}>{m.id} {m.name}</span>)}</div> : null}
          </div>
        </div>
        {a ? <p className="impact">{a.impact}</p> : null}
      </div>
      {c.steps.map((st, i) => {
        const last = i === c.steps.length - 1 && c.steps.length > 1;
        const key = `${c.id}:${st.index}`;
        const open = s.expanded.includes(key);
        const evs = open ? st.eventIds.map((id) => byId.get(id)).filter((e): e is LogEvent => !!e) : [];
        return (
          <div key={key}>
            <div className="connector" />
            <article className={"card step" + (last ? " final" : "") + " animate-card-in"} style={{ animationDelay: `${(i + 1) * 150}ms` }}>
              <div className="n">{st.index}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="step-top"><h3>{st.title}</h3><span className="mono faint" style={{ fontSize: ".75rem" }}>{hhmmss(st.ts)}</span></div>
                <p>{st.summary}</p>
                <Evidence rows={explain(st, s.events ?? [])} condition={RULE_CONDITION[st.rule]} />
                <button className="expand" aria-expanded={open} onClick={() => inc.toggleStep(key)}>
                  {open ? "Hide" : "Show"} {fmtN(st.eventIds.length)} linked log{st.eventIds.length === 1 ? "" : "s"} {open ? "▴" : "▾"}
                </button>
                {open ? (
                  <div className="linked">
                    {evs.slice(0, 8).map((e) => (
                      <div key={e.id}>
                        {e.ts.slice(11, 23)} {e.ip} {e.method} {e.path} <span className={"st-" + String(e.status)[0]}>{e.status}</span>
                        {e.user ? " user=" + e.user : ""}{e.apiKey ? " key=" + e.apiKey : ""}{e.bytes >= 1e6 ? ` ${Math.round(e.bytes / 1e6)}MB` : ""}
                      </div>
                    ))}
                    {evs.length > 8 ? <div className="faint">+{fmtN(evs.length - 8)} more</div> : null}
                  </div>
                ) : null}
              </div>
              <span className="rule" title={RULE_CONDITION[st.rule]}>{st.rule}</span>
            </article>
          </div>
        );
      })}
    </div>
  );
}

function Evidence({ rows, condition }: { rows: { label: string; observed: number; threshold: number; unit: string; op: ">=" | "<="; met: boolean }[]; condition: string }) {
  if (!rows.length) return null;
  return (
    <div className="evidence" title={condition}>
      {rows.map((r) => (
        <span key={r.label} className={"ev " + (r.met ? "met" : "unmet")}>
          <span aria-hidden="true">{r.met ? "✓" : "–"}</span> {r.label}: <b>{fmtN(r.observed)}{r.unit ? " " + r.unit : ""}</b>
          <span className="faint"> {r.op === ">=" ? "≥" : "≤"} {fmtN(r.threshold)}{r.unit ? " " + r.unit : ""}</span>
          <span className="sr-only">{r.met ? " threshold met" : " threshold not met"}</span>
        </span>
      ))}
      <div className="ev-cond">{condition}</div>
    </div>
  );
}

/** First step → last step whose rule differs from the first (a pivot repeats step 1's rule). */
function chainTitle(c: AttackChain): string {
  const first = c.steps[0];
  if (!first) return "";
  const last = [...c.steps].reverse().find((x) => x.rule !== first.rule);
  return last ? `${first.title} → ${last.title}` : first.title;
}
