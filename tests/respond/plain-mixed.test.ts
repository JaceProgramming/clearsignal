// describeChain / describeWatch on the real bundled mixed log (ROUND3.1 wording limits).
import { describe, expect, it } from "vitest";
import { loadScenario } from "@/data/scenarios";
import { detect } from "@/engine/detect";
import { watchHits } from "@/engine/explain";
import { describeChain, describeWatch } from "@/respond/plain";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("plain words on the mixed log", () => {
  const { chains, hits } = detect(loadScenario("mixed"), "mixed");

  it("three chains, one watch hit", () => {
    expect(chains).toHaveLength(3);
    expect(watchHits(hits, chains)).toHaveLength(1);
  });

  it("story lines and next steps are at most 12 words; titles at most 32 chars", () => {
    for (const c of chains) {
      const d = describeChain(c);
      expect(d.title.length).toBeLessThanOrEqual(32);
      for (const line of [...d.story, ...d.nextSteps]) expect(words(line), line).toBeLessThanOrEqual(12);
    }
    for (const h of watchHits(hits, chains)) {
      const w = describeWatch(h);
      expect(w.title.length).toBeLessThanOrEqual(32);
      for (const sentence of w.detail.split(/(?<=[.;])\s+/)) expect(words(sentence), sentence).toBeLessThanOrEqual(12);
    }
  });
});
