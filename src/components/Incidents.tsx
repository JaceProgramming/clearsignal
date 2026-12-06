"use client";
// Round 3 main view: verdict, incident cards (one per chain) and the watching list.
import { useState } from "react";
import type { AutoDecision } from "@/types";
import type { Incident } from "@/state/useIncident";
import { emailLine, type CardModel, type Verdict } from "@/state/verdict";
import { fmtN } from "./format";

export function VerdictView({ inc, verdict }: { inc: Incident; verdict: Verdict }) {
  const r = inc.s.response;
  if (!r) return null;
  const st = r.stats;
  const chains = r.chains.length;
  const live = r.assessments.some((a) => a.source === "live");
  const ai = chains ? (live ? "live" : "cached") : "not needed";
  return (
    <section className={"verdict " + verdict.tone} aria-live="polite">
      <p className="verdict-text">
        <span className="verdict-icon" aria-hidden="true">{verdict.tone === "alert" ? "!" : "✓"}</span>
        <span>{verdict.sentence}</span>
      </p>
      <ul className="summary">
        <li>{fmtN(st.raw)} lines read{inc.s.scenario === "upload" && inc.s.upload ? <> from {inc.s.upload.name}</> : null}</li>
        <li>{st.droppedPct.toFixed(1)}% ignored as normal</li>
        <li>{fmtN(chains)} incident{chains === 1 ? "" : "s"}</li>
        <li>AI: <b>{ai}</b></li>
        {chains ? <li>{emailLine(r.alert)}</li> : null}
      </ul>
    </section>
  );
}

const TIER: Record<AutoDecision, { icon: string; word: string }> = {
  "auto-block": { icon: "▲", word: "Serious" },
  "needs-approval": { icon: "⚠", word: "Needs your OK" },
  watch: { icon: "◔", word: "Low risk" },
};

export function IncidentCard({ inc, card }: { inc: Incident; card: CardModel }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<number[]>([]);
  const { chain, assessment, tier, block, text } = card;
  const r = inc.s.response;
  const ips = chain.entities.ips;
  const emailed = block?.by === "auto" && r?.alert?.status === "sent";
  const t = TIER[tier];
  const bodyId = `inc-${chain.id}`;
  return (
    <article className={"inc" + (block ? " blocked" : "")}>
      <div className="inc-top">
        <span className={"tier " + tier}><span aria-hidden="true">{t.icon}</span> {t.word}</span>
        {assessment ? <span className="risk">Risk {assessment.riskScore} of 100</span> : null}
      </div>
      <h2 className="inc-head">{text.headline}</h2>
      {block ? (
        <div className="inc-act done">
          <p>
            <span aria-hidden="true">✓ </span>
            {block.by === "auto" ? "Blocked for you" : "Blocked"}: {ips.join(", ")} <span className="muted">(demo block)</span>
            {emailed ? <> · Admin emailed</> : null}
          </p>
          <button type="button" className="btn-2" onClick={() => inc.unblock(chain.id)}>Undo</button>
        </div>
      ) : (
        <div className="inc-act">
          <button type="button" className={tier === "watch" ? "btn-2" : "btn-1"} onClick={() => inc.block(chain.id, "manual")}>
            {tier === "watch" ? "Block anyway" : "Block it"}
          </button>
          <p className="muted">Blocks {ips.join(", ")} (demo block)</p>
        </div>
      )}
      <button type="button" className="inc-more" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
        {open ? "Hide" : "What happened and what to do"} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <div id={bodyId} className="inc-body">
          <h3>What happened</h3>
          <ol className="story-list">{text.story.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <h3>What to do next</h3>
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

export function Watching({ items }: { items: { hit: { id: string }; text: { headline: string; detail: string } }[] }) {
  if (!items.length) return null;
  return (
    <section className="watching" aria-label="Keeping an eye on">
      <h2>Keeping an eye on</h2>
      <ul>
        {items.map(({ hit, text }) => (
          <li key={hit.id}><span aria-hidden="true">◔ </span><b>{text.headline}.</b> {text.detail}</li>
        ))}
      </ul>
    </section>
  );
}
