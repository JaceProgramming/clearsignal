// respond: Round 3 admin alert email (pure: no I/O, no clock). Built only when a chain decides auto-block,
// or as a test alert (`test: true`, sent by the owner from the dashboard) about the most serious chain.
// Every log-derived string goes through escapeHtml in the html part. Inline styles only, no images.
import type { AiAssessment, AttackChain, RuleHit, Stage1Stats } from "@/types";
import { watchHits } from "@/engine/explain";
import { decide } from "./policy";
import { describeChain, listOf } from "./plain";

export type AlertEmail = { subject: string; html: string; text: string; signature: string };

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** FNV-1a, 32 bit, as 8 hex chars. */
function fnv(s: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

const isInternal = (ip: string) => ip.startsWith("10.");

type Blocked = { chain: AttackChain; assessment: AiAssessment; d: ReturnType<typeof describeChain>; ips: string[]; auto: boolean };

/** null when no chain decides auto-block. With `test`, the most serious chain is reported instead; null only with no chains. */
export function buildAlertEmail(input: {
  chains: AttackChain[];
  assessments: AiAssessment[];
  stats: Stage1Stats;
  hits: RuleHit[];
  test?: boolean;
}): AlertEmail | null {
  const { chains, assessments, stats, hits } = input;
  const byId = new Map(assessments.map((a) => [a.chainId, a]));
  const decided = chains.flatMap((c) => {
    const a = byId.get(c.id);
    return a ? [{ chain: c, assessment: a, decision: decide(a) }] : [];
  });
  const byRisk = [...decided].sort((x, y) => y.assessment.riskScore - x.assessment.riskScore);
  const autos = byRisk.filter((x) => x.decision === "auto-block");
  const picked = autos.length ? autos : input.test ? byRisk.slice(0, 1) : [];
  const blocked: Blocked[] = picked.map(({ chain, assessment, decision }) => ({
    chain, assessment, d: describeChain(chain, assessment), ips: chain.entities.ips.filter((ip) => !isInternal(ip)), auto: decision === "auto-block",
  }));
  if (!blocked.length) return null;
  const anyAuto = blocked.some((b) => b.auto);

  const waiting = decided.filter((x) => x.decision === "needs-approval" && !blocked.some((b) => b.chain.id === x.chain.id)).length;
  const watching = decided.filter((x) => x.decision === "watch").length + watchHits(hits, chains).length;

  const n = blocked.length;
  const what = anyAuto ? (n === 1 ? "Attack blocked" : `${n} attacks blocked`) : "Attack found";
  const subject = `[Signal in the Noise] ${input.test ? "Test alert: " : ""}${what}: ${blocked[0].d.headline}`;
  const intro =
    (input.test ? "This is a test alert you sent from the dashboard. " : "") +
    (anyAuto
      ? `Signal in the Noise blocked ${n === 1 ? "an attack" : `${n} attacks`} for you. Here is what happened and what to do next.`
      : "Signal in the Noise found an attack. Here is what happened and what to do next.");
  const did = (b: Blocked) =>
    !b.auto
      ? "Nothing was blocked yet. The risk is below 90, so it waits for your OK in the dashboard."
      : b.ips.length
      ? `We blocked ${listOf(b.ips)} (demo block: the block is simulated in the dashboard).`
      : "There was no outside address to block, so we flagged it for you (demo block).";
  const waitLine = waiting
    ? `${waiting} other ${waiting === 1 ? "incident needs" : "incidents need"} your OK in the dashboard.`
    : anyAuto ? "No other incident needs your OK." : "";
  const watchLine = watching ? `There ${watching === 1 ? "is also 1 smaller thing" : `are also ${watching} smaller things`} we are watching.` : "";
  const statsLine = `We read ${stats.raw.toLocaleString("en-US")} log lines and set aside ${stats.droppedPct.toFixed(1)}% as normal traffic.`;

  const text = [
    intro,
    "",
    ...blocked.flatMap((b) => [
      `== ${b.d.headline} (risk ${b.assessment.riskScore}/100)`,
      "What happened:",
      ...b.d.story.map((s) => `- ${s}`),
      `What we did: ${did(b)}`,
      "What to do next:",
      ...b.d.nextSteps.map((s, i) => `${i + 1}. ${s}`),
      "",
    ]),
    ...(waitLine ? [waitLine] : []),
    ...(watchLine ? [watchLine] : []),
    statsLine,
    "Open the dashboard to approve, undo or see the technical details.",
  ].join("\n");

  const P = "margin:0 0 12px;font-size:16px;line-height:1.5;color:#1a1a1a;";
  const H = "margin:24px 0 8px;font-size:20px;line-height:1.3;color:#1a1a1a;";
  const L = "margin:0 0 12px;padding-left:22px;font-size:16px;line-height:1.5;color:#1a1a1a;";
  const B = "font-weight:bold;";
  const li = (items: string[]) => items.map((s) => `<li style="margin:0 0 6px;">${escapeHtml(s)}</li>`).join("");
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;padding:16px;background:#ffffff;">`,
    `<p style="${P}">${escapeHtml(intro)}</p>`,
    ...blocked.map((b) => [
      `<h2 style="${H}">${escapeHtml(b.d.headline)}</h2>`,
      `<p style="${P}"><span style="${B}">Risk ${b.assessment.riskScore}/100</span></p>`,
      `<p style="${P}${B}">What happened</p><ul style="${L}">${li(b.d.story)}</ul>`,
      `<p style="${P}"><span style="${B}">What we did:</span> ${escapeHtml(did(b))}</p>`,
      `<p style="${P}${B}">What to do next</p><ol style="${L}">${li(b.d.nextSteps)}</ol>`,
    ].join("")),
    ...(waitLine || watchLine ? [`<p style="${P}">${escapeHtml([waitLine, watchLine].filter(Boolean).join(" "))}</p>`] : []),
    `<p style="${P}color:#555555;">${escapeHtml(statsLine)}</p>`,
    `<p style="${P}color:#555555;">Open the dashboard to approve, undo or see the technical details.</p>`,
    `</div>`,
  ].join("\n");

  const id = JSON.stringify(blocked.map((b) => [b.chain.steps.map((s) => s.rule), b.ips, b.chain.entities.users, b.chain.entities.apiKeys, b.chain.startTs]));
  const signature = fnv(id, 0x811c9dc5) + fnv(id, 0x01234567);
  return { subject, html, text, signature };
}
