"use client";
// H7: the 14 MITRE ATT&CK Enterprise tactics in kill-chain order (taxonomy names, not figures).
import type { AiAssessment } from "@/types";

const TACTICS = [
  "Reconnaissance", "Resource Development", "Initial Access", "Execution", "Persistence",
  "Privilege Escalation", "Defense Evasion", "Credential Access", "Discovery", "Lateral Movement",
  "Collection", "Command and Control", "Exfiltration", "Impact",
];
const norm = (t: string) => t.toLowerCase().replace(/[^a-z]/g, "");

export function MitreStrip({ assessments }: { assessments: AiAssessment[] }) {
  const hits = new Map<string, string[]>();
  for (const a of assessments) for (const m of a.mitre) {
    const k = norm(m.tactic);
    hits.set(k, [...(hits.get(k) ?? []), m.id].filter((v, i, arr) => arr.indexOf(v) === i));
  }
  const hitCount = TACTICS.filter((t) => hits.has(norm(t))).length;
  return (
    <div className="mitre-strip" aria-label={`MITRE ATT&CK kill chain: ${hitCount} of ${TACTICS.length} tactics observed`}>
      {TACTICS.map((t) => {
        const ids = hits.get(norm(t));
        return (
          <div key={t} className={"tactic" + (ids ? " hit" : "")} title={ids ? `${t}: ${ids.join(", ")}` : `${t}: not observed`}>
            <span className="tname">{ids ? "▲ " : ""}{t}</span>
            {ids ? <span className="tids">{ids.join(" ")}</span> : null}
          </div>
        );
      })}
    </div>
  );
}
