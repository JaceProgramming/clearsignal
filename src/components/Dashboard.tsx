"use client";
// Round 3.1 main view: a light dashboard. Before the click: one headline, one button.
import { useEffect, useState } from "react";
import { useIncident } from "@/state/useIncident";
import { cardsFor, countsFor, statusFor, watchFor } from "@/state/verdict";
import { Header } from "./Header";
import { RunCard } from "./RunCard";
import { Progress } from "./Progress";
import { Gauge, IncidentTable, StatusCard, Tiles } from "./Result";
import { Details } from "./Details";

export function Dashboard() {
  const inc = useIncident();
  const { s, busy, check, takeFile } = inc;
  const [drag, setDrag] = useState(false);

  // ?demo=1 just presses the button
  useEffect(() => {
    if (new URLSearchParams(location.search).get("demo") !== "1") return;
    const id = setTimeout(() => check("sample"), 600);
    return () => clearTimeout(id);
  }, [check]);

  const done = !busy && !!s.response && (s.status === "active-breach" || s.status === "contained" || s.status === "all-clear");
  const cards = done ? cardsFor(s) : [];
  const watch = done ? watchFor(s) : [];
  const counts = countsFor(cards, watch);
  const msg = s.uploadMsg?.err ? s.uploadMsg.text : s.error;

  return (
    <div
      className="page"
      onDragEnter={(e) => { e.preventDefault(); if (!busy) setDrag(true); }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void takeFile(e.dataTransfer.files[0]); }}
    >
      <Header inc={inc} done={done} />
      <main className={"col" + (done ? " wide" : "")}>
        {busy ? <Progress inc={inc} /> : !done ? <RunCard inc={inc} drag={drag} /> : null}
        {done && s.response ? (
          <>
            {msg ? <p className="run-err" role="alert">{msg}</p> : null}
            {drag ? <p className="drop-hint">Drop the file to check it</p> : null}
            <div className="top-grid">
              <StatusCard inc={inc} status={statusFor(cards, counts)} cards={cards} />
              <Gauge cards={cards} />
            </div>
            <Tiles inc={inc} counts={counts} total={cards.length + watch.length} />
            <IncidentTable inc={inc} cards={cards} watch={watch} />
          </>
        ) : null}
        {done && s.advanced ? <Details inc={inc} cards={cards} /> : null}
        <p className="foot">Demo data. Blocks are simulated.</p>
      </main>
    </div>
  );
}
