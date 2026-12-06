"use client";
import { useEffect } from "react";
import { useIncident } from "@/state/useIncident";
import { TopBar } from "./TopBar";
import { LogFeed } from "./LogFeed";
import { Storyboard } from "./Storyboard";
import { Drawer } from "./Drawer";

export function Dashboard() {
  const inc = useIncident();
  const { selectScenario, simulate, contain, reset } = inc;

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
      <div className="narrow-note">Best viewed at ≥1280px wide</div>
      <div className="app">
        <TopBar inc={inc} />
        <main className="cols">
          <LogFeed inc={inc} />
          <Storyboard inc={inc} />
          <Drawer inc={inc} />
        </main>
      </div>
    </>
  );
}
