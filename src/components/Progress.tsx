"use client";
// Round 3 progress: three plain steps with a count each, skeleton cards so nothing jumps.
import type { Incident } from "@/state/useIncident";
import { fmtN } from "./format";

type St = "done" | "active" | "todo";

export function Progress({ inc }: { inc: Incident }) {
  const { s } = inc;
  const total = s.events?.length ?? 0;
  const r = s.response;
  const reading: St = s.status === "streaming" ? "active" : "done";
  const sorting: St = r ? "done" : s.shown >= total && total > 0 ? "active" : "todo";
  const asking: St = r ? "active" : "todo";
  const chains = r?.chains.length ?? 0;
  const steps: { st: St; text: string; count: string }[] = [
    { st: reading, text: "Reading your log lines", count: `${fmtN(s.shown)} of ${fmtN(total)}` },
    { st: sorting, text: "Setting aside normal traffic", count: r ? `${fmtN(r.stats.dropped)} lines are normal` : "…" },
    { st: asking, text: s.owner === "on" ? "Asking the live AI about what is left" : "Loading the saved AI answer", count: r ? (chains ? `${fmtN(chains)} incident${chains === 1 ? "" : "s"} to check` : "nothing to ask") : "…" },
  ];
  return (
    <section className="progress" aria-label="Checking your logs">
      <ol className="steps" aria-live="polite">
        {steps.map((x) => (
          <li key={x.text} className={"is-" + x.st}>
            <span className="step-icon" aria-hidden="true">{x.st === "done" ? "✓" : x.st === "active" ? <span className="spinner" /> : "○"}</span>
            <span className="step-text">{x.text}</span>
            <span className="step-count">{x.count}</span>
            <span className="sr-only">{x.st === "done" ? "done" : x.st === "active" ? "in progress" : "waiting"}</span>
          </li>
        ))}
      </ol>
      <div className="skel" style={{ height: "4.5rem" }} />
      <div className="skel" style={{ height: "8rem" }} />
      <div className="skel" style={{ height: "8rem" }} />
    </section>
  );
}
