// Feed Vercel runtime JSONL (or raw db.latency messages) via stdin.
// Aggregate only fixed event fields. Never echo log messages or request details.
import { createInterface } from "node:readline";
import { appendFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { estimates } from "./lib/db-estimates.mjs";
import { readTimings } from "./lib/db-window.mjs";

const { values: { snapshot } } = parseArgs({ options: { snapshot: { type: "string" } } });
const input = createInterface({ input: process.stdin });
const { samples, windows } = await readTimings(input, Boolean(snapshot)).catch(error => {
  console.error("Database report unavailable.", error.message);
  process.exit(1);
});
if (!samples.length) {
  console.error("No database timing samples. Check the selected window and retention.");
  process.exit(1);
}
if (snapshot) {
  const record = { type: "db.latency.window", ...windows[0] };
  writeFileSync(snapshot, JSON.stringify(record) + "\n", { flag: "wx", mode: 0o600 });
}
const groups = new Map();
for (const sample of samples) {
  const { operation } = sample;
  if (!groups.has(operation)) groups.set(operation, []);
  groups.get(operation).push(sample);
}

const lines = [
  "| Operation | Samples | Est. calls | P50 ms | P95 ms | Timeouts | Errors | Est. timeout rate |",
  "|---|---:|---:|---:|---:|---:|---:|---:|",
];
for (const [name, rows] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  const { observed, estimatedCalls, medianMs, p95Ms, timeouts, errors, timeoutFraction } = estimates(rows);
  const rate = timeoutFraction === null ? "—" : (100 * timeoutFraction).toFixed(2) + "%";
  lines.push(`| ${name} | ${observed} | ${estimatedCalls} | ${medianMs ?? "—"} | ${p95Ms ?? "—"} | ${timeouts} | ${errors} | ${rate} |`);
}
lines.push("", "Estimates use inverse sampling weights. Dashes indicate fewer than 100 observed events.");
for (const window of windows) {
  lines.push(`- ${window.start} to ${window.end} · ${window.samples.length} samples`);
}
const markdown = lines.join("\n") + "\n";
process.stdout.write(markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
