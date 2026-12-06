"use client";
// H5 Play demo: autoplays the DEMO.md path. Captions read every number from state.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Incident, IncidentState } from "./useIncident";

export type Caption = (s: IncidentState) => string;

const fmt = (n: number) => n.toLocaleString("en-US");
const msTxt = (n: number) => (n < 1 ? "<1" : n < 10 ? n.toFixed(1) : n.toFixed(0));

class Stopped extends Error {}

export function useDemo(inc: Incident) {
  const [running, setRunning] = useState(false);
  const [caption, setCaption] = useState<Caption | null>(null);
  const token = useRef(0);
  const incRef = useRef(inc);
  incRef.current = inc;

  const stop = useCallback(() => {
    token.current++;
    setRunning(false);
  }, []);

  const play = useCallback(async () => {
    const my = ++token.current;
    setRunning(true);
    const alive = () => { if (my !== token.current) throw new Stopped(); };
    const sleep = async (ms: number) => { await new Promise((r) => setTimeout(r, ms)); alive(); };
    const until = async (pred: (s: IncidentState) => boolean, timeout = 15000) => {
      const t0 = Date.now();
      while (!pred(incRef.current.getState())) {
        if (Date.now() - t0 > timeout) throw new Stopped();
        await sleep(100);
      }
    };
    const say = (c: Caption) => setCaption(() => c);
    const st = () => incRef.current.getState();

    try {
      // 1. scenario A, simulate
      incRef.current.selectScenario("cred-stuffing");
      await sleep(300);
      incRef.current.simulate();
      say((s) => `Replaying ${fmt(s.events?.length ?? 0)} web-app logs: ${fmt(s.shown)} so far. Nobody reads all of these.`);
      await until((s) => s.status === "analyzing");
      say((s) => s.response
        ? `Stage 1 rule engine dropped ${s.response.stats.droppedPct.toFixed(1)}% of the noise in ${msTxt(s.stage1Ms)} ms: ${fmt(s.response.stats.flagged)} events left.`
        : "Stage 1 running…");
      await until((s) => s.status === "active-breach" || s.status === "all-clear");
      await sleep(2500);

      // 2. storyboard + AI
      const r = st().response;
      const chain = r?.chains[0];
      if (r && chain) {
        say((s) => {
          const c = s.response?.chains[0];
          return c ? `${fmt(s.response!.stats.chains)} attack chain${s.response!.stats.chains === 1 ? "" : "s"}: ${c.steps.map((x) => x.title).join(" → ")}. Only these ${fmt(s.response!.stats.flagged)} events go to the AI.` : "";
        });
        await sleep(3500);
        incRef.current.toggleStep(`${chain.id}:1`);
        say((s) => {
          const c = s.response?.chains[0];
          return c ? `Card 1 expands to its ${fmt(c.steps[0].eventIds.length)} raw logs, highlighted in the feed.` : "";
        });
        await sleep(3000);
        say((s) => {
          const a = s.response?.assessments[0];
          return a ? `AI (${a.source === "cache" ? "cached" : "live"}, ${msTxt(a.stage2Ms)} ms): risk ${a.riskScore}/100, ${fmt(a.mitre.length)} MITRE ATT&CK techniques, impact in plain English.` : "";
        });
        await sleep(3500);
        say((s) => {
          const e = s.response?.economics;
          if (!e || !e.withFilter.estTokens) return "";
          return `Rules first: ~${Math.round(e.withoutFilter.estTokens / e.withFilter.estTokens)}× fewer tokens and ~${Math.round(e.withoutFilter.estUsd / e.withFilter.estUsd)}× cheaper than sending all ${fmt(e.withoutFilter.events)} logs to the AI (est.).`;
        });
        await sleep(3500);

        // 3. copy rule, contain, 403 stream
        const plan = st().plans[0];
        if (plan) {
          // clipboard may never settle without a user gesture: don't wait on it
          await Promise.race([incRef.current.copy("Nginx rule", plan.nginxRule, "system"), new Promise((r) => setTimeout(r, 400))]);
          alive();
          say((s) => `Nginx rule copied: blocks ${s.plans.flatMap((p) => p.attackerIps).join(", ")}.`);
          await sleep(2500);
        }
        incRef.current.contain("system");
        await until((s) => s.status === "contained");
        say((s) => `Contained. The attacker keeps trying: ${fmt(s.blockedCount)} requests blocked with 403 so far.`);
        await sleep(6500);
      }

      // 4. stress test
      incRef.current.selectScenario("normal");
      await sleep(300);
      incRef.current.simulate();
      say((s) => `Stress test: ${fmt(s.events?.length ?? 0)} normal events with decoys (office NAT, forgotten password, real admin change).`);
      await until((s) => s.status === "all-clear" || s.status === "active-breach");
      say((s) => s.response
        ? `${s.status === "all-clear" ? "All clear" : "Alert"}: ${fmt(s.response.stats.raw)} events, ${fmt(s.response.stats.chains)} chain${s.response.stats.chains === 1 ? "" : "s"}${s.response.chains.length ? "" : ", AI not called"}.`
        : "");
      await sleep(6000);
      setRunning(false);
      setCaption(null);
    } catch (err) {
      if (!(err instanceof Stopped)) throw err;
    }
  }, []);

  // Any real user click or key stops autoplay.
  useEffect(() => {
    if (!running) return;
    const onUser = (e: Event) => { if (e.isTrusted) { stop(); setCaption(null); } };
    const id = setTimeout(() => {
      addEventListener("pointerdown", onUser, true);
      addEventListener("keydown", onUser, true);
    }, 0);
    return () => {
      clearTimeout(id);
      removeEventListener("pointerdown", onUser, true);
      removeEventListener("keydown", onUser, true);
    };
  }, [running, stop]);

  const dismiss = useCallback(() => { stop(); setCaption(null); }, [stop]);

  return { running, caption, play, stop, dismiss };
}

export type Demo = ReturnType<typeof useDemo>;
