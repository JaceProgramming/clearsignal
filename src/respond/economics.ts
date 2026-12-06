// STUB: economics. The owning lane replaces this (docs/CONTRACT.md, "Module exports").
import type { EconomicsFn } from "@/types";

export const economics: EconomicsFn = () => ({
  withoutFilter: { events: 0, estTokens: 0, estUsd: 0, estSeconds: 0 },
  withFilter: { events: 0, estTokens: 0, estUsd: 0, estSeconds: 0 },
  pricingNote: "",
});
