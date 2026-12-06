"use client";
// Round 3 main view: one centred column, one button, one answer.
import { useEffect, useState } from "react";
import { useIncident } from "@/state/useIncident";
import { cardsFor, verdictFor, watchFor } from "@/state/verdict";
import { Header } from "./Header";
import { RunCard } from "./RunCard";
import { Progress } from "./Progress";
import { IncidentCard, VerdictView, Watching } from "./Incidents";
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

  const done = s.status === "active-breach" || s.status === "contained" || s.status === "all-clear";
  const cards = done ? cardsFor(s) : [];
  const watch = done ? watchFor(s) : [];
  const verdict = verdictFor(cards, watch.length);

  return (
    <div
      className="page"
      onDragEnter={(e) => { e.preventDefault(); if (!busy) setDrag(true); }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void takeFile(e.dataTransfer.files[0]); }}
    >
      <Header inc={inc} />
      <main className="col">
        {busy ? <Progress inc={inc} /> : !done ? <RunCard inc={inc} compact={false} drag={drag} /> : null}
        {done ? (
          <>
            <VerdictView inc={inc} verdict={verdict} />
            {cards.map((c) => <IncidentCard key={c.chain.id} inc={inc} card={c} />)}
            <Watching items={watch} />
            <RunCard inc={inc} compact drag={drag} />
          </>
        ) : null}
        <Details inc={inc} />
        <p className="foot">Synthetic demo data. Blocking is simulated in this demo; email alerts are real in owner mode.</p>
      </main>
    </div>
  );
}
