import { describe, expect, it } from "vitest";
import { buildAlertEmail, escapeHtml } from "@/respond/alertEmail";
import { cachedFor } from "@/ai/cache";
import type { AiAssessment, AttackChain, RuleHit } from "@/types";
import { asMixed, bruteHit, chainA, chainB, chainScan } from "./fixtures";

const JARGON = /\bR\d\b|R\d_|\bT1\d{3}|mitre|exfil|privesc|\bwaf\b|stage \d|\btok\b/i;

const assessed = (c: AttackChain, riskScore?: number): AiAssessment => ({
  chainId: c.id, ...cachedFor(c), ...(riskScore === undefined ? {} : { riskScore }), source: "cache", stage2Ms: 1,
});

function mixedInput() {
  const { stats } = chainA();
  const chains = [asMixed(chainA().chain, "c-a"), asMixed(chainB(), "c-b"), chainScan()];
  const hits: RuleHit[] = [bruteHit()];
  return { chains, assessments: chains.map((c) => assessed(c)), stats: { ...stats, raw: 3500, dropped: 3400, droppedPct: 97.1, chains: 3 }, hits };
}

describe("buildAlertEmail", () => {
  it("null when there are no chains", () => {
    const { stats } = chainA();
    expect(buildAlertEmail({ chains: [], assessments: [], stats, hits: [] })).toBeNull();
  });

  it("null when no chain decides auto-block", () => {
    const i = mixedInput();
    const chains = i.chains.slice(1);
    expect(buildAlertEmail({ ...i, chains, assessments: chains.map((c) => assessed(c)) })).toBeNull();
  });

  it("null when an assessment is missing for the only high chain", () => {
    const i = mixedInput();
    expect(buildAlertEmail({ ...i, assessments: [] })).toBeNull();
  });

  it("mixed: what happened, what we did, next steps, how many wait for approval", () => {
    const m = buildAlertEmail(mixedInput())!;
    expect(m).not.toBeNull();
    expect(m.subject).toMatch(/blocked/i);
    expect(m.subject).toMatch(/broke into an account/i);
    expect(m.subject.length).toBeLessThanOrEqual(120);
    for (const body of [m.html, m.text]) {
      expect(body).toContain("203.0.113.7");
      expect(body).toMatch(/m\.chen/);
      expect(body).toMatch(/2 other incidents need your OK/);
      expect(body).toMatch(/1 smaller thing we are watching/);
      expect(body).toContain("3,500");
      expect(body).toContain("97.1%");
      expect(body).toMatch(/demo block/i);
      expect(body).not.toMatch(JARGON);
    }
    expect(m.text).not.toMatch(/<[a-z]/i);
    expect(m.html).not.toMatch(/<img|<link|<style|class=/i); // inline styles, no images
    expect(m.signature).toMatch(/^[0-9a-f]{8,}$/);
  });

  it("escapes every log-derived string in the html", () => {
    const i = mixedInput();
    const evil = "<script>alert(\"x\")</script>&co";
    const a = i.chains[0];
    i.chains[0] = { ...a, entities: { ...a.entities, users: [evil], ips: ["203.0.113.7\"><b>x</b>"] } };
    const m = buildAlertEmail(i)!;
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("<b>x</b>");
    expect(m.html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;co");
    expect(m.text).toContain(evil);
  });

  it("escapeHtml covers the five characters", () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe("&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  });

  it("signature is stable for the same incident and differs for another one", () => {
    const one = buildAlertEmail(mixedInput())!.signature;
    expect(buildAlertEmail(mixedInput())!.signature).toBe(one);
    const i = mixedInput();
    i.chains[0] = { ...i.chains[0], entities: { ...i.chains[0].entities, ips: ["203.0.113.9"] } };
    expect(buildAlertEmail(i)!.signature).not.toBe(one);
  });

  it("two auto-block chains: both are in the email", () => {
    const i = mixedInput();
    i.assessments[1] = assessed(i.chains[1], 95);
    const m = buildAlertEmail(i)!;
    expect(m.subject).toMatch(/2 attacks blocked/i);
    expect(m.text).toContain("key_ci_7f3a");
    expect(m.text).toMatch(/1 other incident needs your OK/);
  });
});
