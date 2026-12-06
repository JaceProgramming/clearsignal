"use client";
// Round 3.1 result: status card, risk gauge, three stat tiles with inline-SVG charts, incidents table.
import { useState } from "react";
import type { Incident } from "@/state/useIncident";
import { emailFor, riskWord, timelineFor, type CardModel, type Counts, type Status, type WatchModel } from "@/state/verdict";
import { fmtN, ms } from "./format";

const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);

// ---------- status ----------
/** "live · model · 1.2 s" or "cached · saved answer". Shared by the status chip and each incident. */
export function aiSource(list: { source: "live" | "cache"; model?: string; stage2Ms: number }[]): { live: boolean; text: string } {
  const liveOnes = list.filter((a) => a.source === "live");
  if (!liveOnes.length) return { live: false, text: "cached · saved answer" };
  const slow = Math.max(...liveOnes.map((a) => a.stage2Ms));
  const part = liveOnes.length < list.length ? ` · ${liveOnes.length} of ${list.length}` : "";
  return { live: true, text: `live · ${liveOnes[0].model ?? "AI model"} · ${slow >= 1000 ? (slow / 1000).toFixed(1) + " s" : ms(slow) + " ms"}${part}` };
}

export function StatusCard({ inc, status, cards }: { inc: Incident; status: Status; cards: CardModel[] }) {
  const r = inc.s.response!;
  const src = aiSource(r.assessments);
  const live = src.live;
  const tm = inc.s.testMail;
  const email = tm === "sending" ? "Sending the email…"
    : tm !== "idle" ? (tm.status === "sent" ? `Test email sent${tm.to ? ` to ${tm.to}` : ""}` : tm.reason ?? "The email was not sent.")
    : emailFor(r, cards);
  const emailBad = tm !== "idle" && tm !== "sending" && tm.status !== "sent";
  return (
    <section className={"card-x status " + status.tone} aria-live="polite">
      <div className="status-icon" aria-hidden="true">
        {status.tone === "safe" ? (
          <svg viewBox="0 0 24 24" fill="none"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3z" stroke="currentColor" strokeWidth="2" /><path d="M8 12l3 3 5-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none"><path d="M12 3l10 18H2L12 3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M12 10v5M12 18h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
        )}
      </div>
      <div className="status-text">
        <h2>{status.title}</h2>
        <p>{status.line}</p>
        <div className="status-meta">
          <span className={"chip-ai" + (live ? " live" : "")}>{live ? <span className="chip-dot" aria-hidden="true" /> : null}AI: {r.chains.length ? src.text : "not needed"}</span>
          {email ? <span className={"status-email" + (emailBad ? " err" : "")} role="status">{email}</span> : null}
          {inc.s.owner === "on" && r.chains.length ? (
            <button type="button" className="btn-2 small" disabled={tm === "sending"} onClick={() => void inc.sendTestEmail()}>Send test email</button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

// ---------- gauge ----------
export function Gauge({ cards }: { cards: CardModel[] }) {
  const top = cards.reduce((m, c) => Math.max(m, c.assessment?.riskScore ?? 0), 0);
  const word = cards.length ? riskWord(top) : "None";
  const tone = word === "High" ? "danger" : word === "Medium" ? "warn" : "safe";
  const arc = "M 20 100 A 80 80 0 0 1 180 100";
  return (
    <section className={"card-x gauge " + tone} aria-label={`Highest risk ${top} of 100, ${word}`}>
      <h3 className="tile-label">Highest risk</h3>
      <svg viewBox="0 0 200 112" aria-hidden="true">
        <path d={arc} pathLength={100} className="g-track" />
        <path d={arc} pathLength={100} className="g-val" strokeDasharray={`${top} 100`} />
        <text x="100" y="92" textAnchor="middle" className="g-num">{top}</text>
      </svg>
      <p className="gauge-word">{word}</p>
    </section>
  );
}

// ---------- tiles ----------
export function Tiles({ inc, counts, total }: { inc: Incident; counts: Counts; total: number }) {
  const r = inc.s.response!;
  const st = r.stats;
  const tl = timelineFor(inc.s.events ?? [], r.hits);
  const max = Math.max(1, ...tl.counts);
  const bw = tl.counts.length ? 240 / tl.counts.length : 0;
  const peakAt = tl.peak >= 0 ? tl.start + ((tl.end - tl.start) * (tl.peak + 0.5)) / tl.counts.length : null;
  const segs: [keyof Counts, string][] = [["blocked", "blocked"], ["needOk", "need OK"], ["watching", "watching"]];
  return (
    <div className="tiles">
      <section className="card-x tile">
        <h3 className="tile-label">Lines checked</h3>
        <p className="tile-num">{fmtN(st.raw)}</p>
        <div className="sbar" aria-hidden="true">
          <i className="s-normal" style={{ width: `${pct(st.dropped, st.raw)}%` }} />
          <i className="s-flag" style={{ width: `${Math.max(st.flagged ? 2 : 0, pct(st.flagged, st.raw))}%` }} />
        </div>
        <ul className="legend">
          <li><i className="s-normal" />{st.droppedPct.toFixed(1)}% normal</li>
          <li><i className="s-flag" />{fmtN(st.flagged)} suspicious</li>
        </ul>
      </section>
      <section className="card-x tile">
        <h3 className="tile-label">Incidents</h3>
        <p className="tile-num">{fmtN(total)}</p>
        <div className="sbar" aria-hidden="true">
          {segs.map(([k]) => counts[k] ? <i key={k} className={"s-" + k} style={{ width: `${pct(counts[k], total)}%` }} /> : null)}
        </div>
        <ul className="legend">
          {segs.map(([k, label]) => counts[k] ? <li key={k}><i className={"s-" + k} />{fmtN(counts[k])} {label}</li> : null)}
          {!total ? <li>None found</li> : null}
        </ul>
      </section>
      <section className="card-x tile">
        <h3 className="tile-label">When it happened</h3>
        <p className="tile-num">{peakAt !== null ? hhmm(peakAt) : "—"}</p>
        <svg className="bars" viewBox="0 0 240 48" preserveAspectRatio="none" aria-hidden="true">
          {tl.counts.map((v, i) => (
            <rect key={i} x={i * bw + 1} width={Math.max(1, bw - 2)} y={48 - (v / max) * 46} height={v ? (v / max) * 46 : 0}
              className={i === tl.peak ? "b-peak" : "b-bar"} />
          ))}
          <line x1="0" x2="240" y1="47.5" y2="47.5" className="b-axis" />
        </svg>
        <p className="tile-note">{peakAt !== null ? `Busiest around ${hhmm(peakAt)} UTC` : "Nothing suspicious"}</p>
        <div className="axis"><span>{tl.counts.length ? hhmm(tl.start) : ""}</span><span>{tl.counts.length ? hhmm(tl.end) : ""}</span></div>
      </section>
    </div>
  );
}

// ---------- incidents table ----------
const STATE = {
  blocked: { icon: "✓", word: "Blocked", cls: "safe" },
  "auto-block": { icon: "▲", word: "Serious", cls: "danger" },
  "needs-approval": { icon: "!", word: "Needs OK", cls: "warn" },
  watch: { icon: "◔", word: "Watching", cls: "grey" },
} as const;

export function IncidentTable({ inc, cards, watch }: { inc: Incident; cards: CardModel[]; watch: WatchModel[] }) {
  if (!cards.length && !watch.length) return null;
  return (
    <section className="card-x tbl" aria-label="Incidents">
      <div className="tbl-head" aria-hidden="true"><span>Status</span><span>Incident</span><span>Risk</span><span /></div>
      {cards.map((c) => <ChainRow key={c.chain.id} inc={inc} card={c} />)}
      {watch.map((w) => <WatchRow key={w.hit.id} w={w} />)}
    </section>
  );
}

function ChainRow({ inc, card }: { inc: Incident; card: CardModel }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<number[]>([]);
  const { chain, assessment, tier, block, text } = card;
  const st = block ? STATE.blocked : STATE[tier];
  const risk = assessment?.riskScore ?? 0;
  const id = `row-${chain.id}`;
  return (
    <article className={"tr" + (open ? " open" : "")}>
      <div className="tr-main" onClick={() => setOpen(!open)}>
        <span className={"state " + st.cls}><span aria-hidden="true" className="state-icon">{st.icon}</span>{st.word}</span>
        <button type="button" className="tr-title" aria-expanded={open} aria-controls={id} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
          {text.title}<span aria-hidden="true" className="caret">{open ? "▴" : "▾"}</span>
        </button>
        <span className="risk"><span className={"rbar " + STATE[tier].cls} aria-hidden="true"><i style={{ width: `${risk}%` }} /></span><b>{risk}</b><span className="sr-only"> of 100</span></span>
        <span className="tr-act" onClick={(e) => e.stopPropagation()}>
          {block ? (
            <button type="button" className="link small" onClick={() => inc.unblock(chain.id)}>Undo</button>
          ) : (
            <button type="button" className={tier === "watch" ? "btn-2 small" : "btn-block"} onClick={() => inc.block(chain.id, "manual")}>Block</button>
          )}
        </span>
      </div>
      {open ? (
        <div id={id} className="tr-body">
          <p className="tr-headline">{text.headline}</p>
          <p className="muted">{block ? (block.by === "auto" ? "Blocked for you: " : "Blocked: ") : "Block would stop: "}{chain.entities.ips.join(", ")} (demo block)</p>
          {assessment ? (
            <div className={"ai-says" + (assessment.source === "live" ? " live" : "")}>
              <p className="ai-says-head"><b>What the AI says</b><span className="src-tag">{aiSource([assessment]).text}</span></p>
              <p>{assessment.impact}</p>
            </div>
          ) : null}
          <h4>What happened</h4>
          <ol className="story-list">{text.story.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <h4>What to do next</h4>
          <ul className="todo">
            {text.nextSteps.map((x, i) => (
              <li key={i}>
                <label>
                  <input type="checkbox" checked={done.includes(i)} onChange={() => setDone(done.includes(i) ? done.filter((d) => d !== i) : [...done, i])} />
                  <span>{x}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

function WatchRow({ w }: { w: WatchModel }) {
  const [open, setOpen] = useState(false);
  const id = `row-${w.hit.id}`;
  return (
    <article className={"tr watch" + (open ? " open" : "")}>
      <div className="tr-main" onClick={() => setOpen(!open)}>
        <span className="state grey"><span aria-hidden="true" className="state-icon">◔</span>Watching</span>
        <button type="button" className="tr-title" aria-expanded={open} aria-controls={id} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
          {w.text.title}<span aria-hidden="true" className="caret">{open ? "▴" : "▾"}</span>
        </button>
        <span className="risk none">No action</span>
        <span className="tr-act" />
      </div>
      {open ? (
        <div id={id} className="tr-body">
          <p className="tr-headline">{w.text.headline}</p>
          <p className="muted">{w.text.detail}</p>
        </div>
      ) : null}
    </article>
  );
}
