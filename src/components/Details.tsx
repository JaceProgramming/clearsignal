"use client";
// Round 3: everything technical, closed by default. Reuses the Round 2 components.
import type { Incident } from "@/state/useIncident";
import { Funnel, EconomicsBadge } from "./Metrics";
import { Storyboard } from "./Storyboard";
import { LogFeed } from "./LogFeed";
import { Drawer } from "./Drawer";

export function Details({ inc }: { inc: Incident }) {
  return (
    <details className="tech">
      <summary>Show technical details</summary>
      <div className="tech-body">
        <div className="tech-metrics">
          <Funnel inc={inc} />
          <EconomicsBadge inc={inc} />
        </div>
        <Storyboard inc={inc} />
        <LogFeed inc={inc} />
        <Drawer inc={inc} />
        <button type="button" className="btn-report" disabled={inc.busy} onClick={inc.downloadSample}
          title="The bundled sample as an Nginx combined access.log; drop it back on the page to check it">⇩ Download the sample as access.log</button>
      </div>
    </details>
  );
}
