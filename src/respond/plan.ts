// STUB: buildPlan. The owning lane replaces this (docs/CONTRACT.md, "Module exports").
import type { PlanFn } from "@/types";

export const buildPlan: PlanFn = (chain) => ({
  chainId: chain.id, attackerIps: chain.entities.ips, nginxRule: "", wafRule: "", revokeCommands: [],
});
