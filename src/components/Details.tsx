"use client";
// Advanced view (Settings > Advanced view): how the result was made, for security people.
// Pipeline (rules -> AI -> response), one row per AI assessment, then the Round 2 technical panels.
import type { Incident } from "@/state/useIncident";
import type { CardModel } from "@/state/verdict";
import { Funnel, EconomicsBadge } from "./Metrics";
import { Storyboard } from "./Storyboard";
import { LogFeed } from "./LogFeed";
import { Drawer } from "./Drawer";
import { aiSource } from "./Result";
import { fmtN, ms } from "./format";

const TIER = { "auto-block": "Auto-block (90+)", "needs-approval": "Needs OK (70-89)", watch: "Watch (under 70)" } as const;
const short = (rule: string) => rule.split("_")[0];

export function Details({ inc, cards }: { inc: Incident; cards: CardModel[] }) {
  const { s } = inc;
  const r = s.response!;
  const st = r.stats;
  const sent = new Set(r.chains.flatMap((c) => c.steps.flatMap((x) => x.eventIds))).size;
  const src = aiSource(r.assessments);
  const rules = [...new Set(r.hits.map((h) => h.rule))].sort();
  const blocked = cards.filter((c) => c.block).length;
  const mail = s.testMail !== "idle" && s.testMail !== "sending" ? s.testMail : r.alert;
  const mailText = !mail ? "No email step" : mail.status === "sent" ? `Sent${mail.to ? ` to ${mail.to}` : ""}` : mail.reason ?? mail.status;

  return (
    <section className="adv" aria-label="Advanced view">
      <h2 className="adv-title">Advanced view</h2>

      <ol className="pipe">
        <li className="card-x">
          <p className="pipe-step">1 · Rules (no AI)</p>
          <p className="pipe-num">{fmtN(st.raw)} → {fmtN(st.flagged)} lines</p>
          <p className="muted">{st.droppedPct.toFixed(1)}% set aside in {ms(s.stage1Ms)} ms. {fmtN(r.hits.length)} rule hits ({rules.map(short).join(", ") || "none"}).</p>
        </li>
        <li className={"card-x" + (src.live ? " pipe-live" : "")}>
          <p className="pipe-step">2 · AI</p>
          <p className="pipe-num">{r.chains.length ? `${fmtN(sent)} lines sent` : "Not called"}</p>
          <p className="muted">{r.chains.length ? `${fmtN(r.chains.length)} chain${r.chains.length === 1 ? "" : "s"}, never the full log. Source: ${src.text}.` : "No chain was found, so there was nothing to ask."}</p>
        </li>
        <li className="card-x">
          <p className="pipe-step">3 · Response</p>
          <p className="pipe-num">{fmtN(blocked)} blocked</p>
          <p className="muted">Auto-protect {s.autoProtect ? "on" : "off"}. Email: {mailText}</p>
        </li>
      </ol>

      {cards.length ? (
        <div className="card-x adv-ai">
          <h3 className="tile-label">AI assessments</h3>
          <div className="adv-scroll">
            <table>
              <thead><tr><th>Incident</th><th>Rules</th><th>Lines sent</th><th>Risk</th><th>Decision</th><th>Source</th><th>MITRE ATT&amp;CK</th></tr></thead>
              <tbody>
                {cards.map(({ chain, assessment: a, tier, text }) => (
                  <tr key={chain.id}>
                    <td>{text.title}</td>
                    <td className="mono">{chain.steps.map((x) => short(x.rule)).join(" → ")}</td>
                    <td>{fmtN(new Set(chain.steps.flatMap((x) => x.eventIds)).size)}</td>
                    <td><b>{a?.riskScore ?? "—"}</b></td>
                    <td>{TIER[tier]}</td>
                    <td>{a ? <span className={"src-tag" + (a.source === "live" ? " live" : "")}>{aiSource([a]).text}</span> : "—"}</td>
                    <td className="mono">{a?.mitre.map((m) => m.id).join(" ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="tech-body">
        <div className="tech-metrics">
          <Funnel inc={inc} />
          <EconomicsBadge inc={inc} />
        </div>
        <Storyboard inc={inc} />
        <LogFeed inc={inc} />
        <Drawer inc={inc} />
        <button type="button" className="btn-report" disabled={inc.busy} onClick={inc.downloadSample}
          title="The bundled sample as an Nginx combined access.log; drop it back on the page to check it">⇩ Download the sample as access.log</button>
      </div>
    </section>
  );
}
