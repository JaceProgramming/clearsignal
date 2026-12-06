// STUB: assess. The owning lane replaces this (docs/CONTRACT.md, "Module exports").
import type { AssessFn } from "@/types";

export const assess: AssessFn = async (chain) => ({
  chainId: chain.id, impact: "", mitre: [], riskScore: 0, source: "cache", stage2Ms: 0,
});
