// Writes the committed scenario JSON. Run: node src/data/gen-cli.ts
// Not imported by the app (uses node:fs).
import { writeFileSync } from "node:fs";
import { generateScenario, type BundledScenario } from "./generate.ts";

const ids: BundledScenario[] = ["cred-stuffing", "api-key-abuse", "normal", "mixed"];
for (const id of ids) {
  const events = generateScenario(id);
  const file = new URL(`./scenarios/${id}.json`, import.meta.url);
  writeFileSync(file, JSON.stringify(events) + "\n");
  console.log(`${id}: ${events.length} events`);
}
