// STUB: detect. The owning lane replaces this (docs/CONTRACT.md, "Module exports").
import type { DetectFn } from "@/types";

export const detect: DetectFn = (events) => ({
  stats: { raw: events.length, flagged: 0, dropped: events.length, droppedPct: 100, chains: 0, stage1Ms: 0 },
  hits: [],
  chains: [],
});
