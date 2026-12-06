"use client";
import { useEffect } from "react";
import { useIncident } from "@/state/useIncident";
import { useDemo } from "@/state/useDemo";
import { TopBar } from "./TopBar";
import { LogFeed } from "./LogFeed";
import { Storyboard } from "./Storyboard";
import { Drawer } from "./Drawer";

export function Dashboard() {
  const inc = useIncident();
  const demo = useDemo(inc);
  const { selectScenario, simulate, contain, reset } = inc;
  const { play } = demo;

  useEffect(() => {
    if (new URLSearchParams(location.search).get("demo") === "1") {
      const id = setTimeout(() => void play(), 600);
      return () => clearTimeout(id);
    }
  }, [play]);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("demo") === "1") document.body.classList.add("demo");
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (/INPUT|TEXTAREA/.test(t.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "1") selectScenario("cred-stuffing");
      else if (k === "2") selectScenario("api-key-abuse");
      else if (k === "3") selectScenario("normal");
      else if (k === " " && t.tagName !== "BUTTON") { e.preventDefault(); simulate(); }
      else if (k === "c") contain();
      else if (k === "r") reset();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [selectScenario, simulate, contain, reset]);

  return (
    <>
      <div className="app">
        <TopBar inc={inc} demo={demo} />
        <main className="cols">
          <LogFeed inc={inc} />
          <Storyboard inc={inc} />
          <Drawer inc={inc} />
        </main>
      </div>
      {demo.caption && demo.running ? (
        <div className="caption-bar" role="status" aria-live="polite">
          <span className="caption-tag">{demo.running ? "▶ Demo" : "■ Demo"}</span>
          <span className="caption-text">{demo.caption(inc.s)}</span>
          <button className="caption-x" aria-label="Close caption" onClick={demo.dismiss}>✕</button>
        </div>
      ) : null}
    </>
  );
}
