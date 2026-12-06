import { describe, expect, it } from "vitest";
import { describeChain, describeWatch, RULE_PLAIN } from "@/respond/plain";
import type { AttackChain, RuleHit, RuleId } from "@/types";
import { asMixed, bruteHit, chainA, chainB, chainScan } from "./fixtures";

// Words a non-technical owner should never see (ROUND3: no rule ids, no MITRE, no exfil, privesc, WAF, Stage 1, tok).
const JARGON = /\bR\d\b|R\d_|\bT1\d{3}|mitre|att&ck|exfil|privesc|privilege|escalat|\bwaf\b|stage \d|\btok\b|credential|stuffing|brute|injection|\bapi\b|\bhttp|\b40[134]\b|payload|endpoint/i;

function pivoted(): AttackChain {
  const c = asMixed(chainA().chain, "chain-pivot");
  const r1 = c.steps[0];
  return {
    ...c,
    steps: [...c.steps, { ...r1, index: 4, ts: "2026-12-08T09:40:00.000Z", summary: "12 failed logins across 8 users from 203.0.113.1 in 10 s", eventIds: ["P-001", "P-002"] }],
    entities: { ...c.entities, ips: ["203.0.113.1", "203.0.113.7"] },
  };
}

const lone = (rule: RuleId): AttackChain => ({
  ...chainScan(), id: `lone-${rule}`,
  steps: [{ ...chainScan().steps[0], rule }],
});

const ALL: [string, AttackChain][] = [
  ["A", asMixed(chainA().chain)],
  ["B", asMixed(chainB())],
  ["scan", chainScan()],
  ["pivot", pivoted()],
  ...(Object.keys(RULE_PLAIN) as RuleId[]).map((r) => [`lone ${r}`, lone(r)] as [string, AttackChain]),
];

describe("RULE_PLAIN", () => {
  it("one plain name per rule, no jargon", () => {
    expect(Object.keys(RULE_PLAIN)).toHaveLength(8);
    for (const v of Object.values(RULE_PLAIN)) {
      expect(v.length).toBeGreaterThan(3);
      expect(v).not.toMatch(JARGON);
    }
  });
});

describe("describeChain", () => {
  it.each(ALL)("%s: headline <= 70 chars, one story line per step, 2-4 next steps, no jargon", (_n, chain) => {
    const d = describeChain(chain);
    expect(d.headline.length).toBeGreaterThan(10);
    expect(d.headline.length).toBeLessThanOrEqual(70);
    expect(d.story).toHaveLength(chain.steps.length);
    expect(d.nextSteps.length).toBeGreaterThanOrEqual(2);
    expect(d.nextSteps.length).toBeLessThanOrEqual(4);
    for (const s of [d.headline, ...d.story, ...d.nextSteps]) expect(s).not.toMatch(JARGON);
  });

  it.each(ALL)("%s: short title, 6..32 chars, sentence case, no jargon (ROUND3.1)", (_n, chain) => {
    const { title } = describeChain(chain);
    expect(title.length).toBeGreaterThanOrEqual(6);
    expect(title.length).toBeLessThanOrEqual(32);
    expect(title[0]).toBe(title[0].toUpperCase());
    expect(title.slice(1)).toBe(title.slice(1).toLowerCase());
    expect(title).not.toMatch(JARGON);
    expect(title).not.toMatch(/[.…]$/);
  });

  it.each(ALL)("%s: every story line and next step is at most 12 words (ROUND3.1)", (_n, chain) => {
    const d = describeChain(chain);
    for (const line of [...d.story, ...d.nextSteps]) expect(line.split(/\s+/).filter(Boolean).length, line).toBeLessThanOrEqual(12);
  });

  it("titles for the three mixed stories", () => {
    expect(describeChain(asMixed(chainA().chain)).title).toBe("Account break-in and data theft");
    expect(describeChain(asMixed(chainB())).title).toBe("Leaked key misused");
    expect(describeChain(chainScan()).title).toBe("Site scan and break-in attempt");
    expect(describeChain(pivoted()).title).toBe("Account break-in and data theft");
  });

  it("A: account break-in and data download; next steps name the user and the leak", () => {
    const d = describeChain(asMixed(chainA().chain));
    expect(d.headline).toMatch(/broke into an account/i);
    expect(d.headline).toMatch(/download/i);
    expect(d.story.join(" ")).toContain("m.chen");
    expect(d.nextSteps.join(" ")).toMatch(/password for m\.chen/);
    expect(d.nextSteps.join(" ")).toMatch(/leaked/i);
  });

  it("B: leaked key; next steps revoke that key and check admin rights", () => {
    const d = describeChain(asMixed(chainB()));
    expect(d.headline).toMatch(/key/i);
    expect(d.nextSteps.join(" ")).toContain("key_ci_7f3a");
    expect(d.nextSteps.join(" ")).toMatch(/admin/i);
    expect(d.nextSteps.join(" ")).toMatch(/leaked/i);
  });

  it("scan: website probing; next step is to update the website", () => {
    const d = describeChain(chainScan());
    expect(d.headline).toMatch(/website/i);
    expect(d.story[0]).toContain("203.0.113.88");
    expect(d.story[0]).toContain("40");
    expect(d.story[1]).toContain("6");
    expect(d.nextSteps.join(" ")).toMatch(/update/i);
  });

  it("pivot: the repeated first step says the attacker came back from a new address", () => {
    const d = describeChain(pivoted());
    expect(d.story[3]).toMatch(/came back/i);
    expect(d.story[3]).toContain("203.0.113.1");
  });

  it("counts in the story come from the chain, not from fixed text (D1)", () => {
    const c = chainScan();
    const more = { ...c, steps: [{ ...c.steps[0], eventIds: [...c.steps[0].eventIds, "M-S99"] }, c.steps[1]] };
    expect(describeChain(more).story[0]).toContain("41");
  });
});

describe("describeWatch", () => {
  it("R8: names the account, says nothing got in, no jargon", () => {
    const w = describeWatch(bruteHit());
    expect(w.headline).toContain("j.park");
    expect(w.headline.length).toBeLessThanOrEqual(70);
    expect(w.detail).toContain("9");
    for (const s of [w.headline, w.detail]) expect(s).not.toMatch(JARGON);
  });

  it("R8 title", () => {
    expect(describeWatch(bruteHit()).title).toBe("Password guessing on one account");
  });

  it.each(Object.keys(RULE_PLAIN) as RuleId[])("%s watch text is plain", (rule) => {
    const hit: RuleHit = { ...bruteHit(), rule, entity: { kind: "ip", value: "198.51.100.77" } };
    const w = describeWatch(hit);
    expect(w.headline.length).toBeLessThanOrEqual(70);
    expect(w.title.length).toBeGreaterThanOrEqual(6);
    expect(w.title.length).toBeLessThanOrEqual(32);
    expect(w.title[0]).toBe(w.title[0].toUpperCase());
    for (const s of [w.title, w.headline, w.detail]) expect(s).not.toMatch(JARGON);
  });
});
