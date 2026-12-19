// Feed Vercel runtime JSONL (or raw db.latency messages) via stdin.
// Aggregate only fixed event fields. Never echo log messages or request details.
import { createInterface } from "node:readline";
import { appendFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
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
for (const { operation, elapsedMs, outcome, sampleRate } of samples) {
  if (!groups.has(operation)) groups.set(operation, []);
  groups.get(operation).push({ elapsedMs, weight: 1 / sampleRate, outcome });
}

const lines = [
  "| Operation | Samples | Est. calls | P50 ms | P95 ms | Timeouts | Errors | Est. timeout rate |",
  "|---|---:|---:|---:|---:|---:|---:|---:|",
];
for (const [name, rows] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  rows.sort((a, b) => a.elapsedMs - b.elapsedMs);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  const timeouts = rows.filter(row => row.outcome === "timeout");
  const errors = rows.filter(row => row.outcome === "error").length;
  const enough = rows.length >= 100;
  const percentile = fraction => {
    if (!enough) return "—";
    let weight = 0;
    return rows.find(row => (weight += row.weight) >= total * fraction).elapsedMs;
  };
  const rate = enough ? (100 * timeouts.reduce((sum, row) => sum + row.weight, 0) / total).toFixed(2) + "%" : "—";
  lines.push(`| ${name} | ${rows.length} | ${Math.round(total)} | ${percentile(0.5)} | ${percentile(0.95)} | ${timeouts.length} | ${errors} | ${rate} |`);
}
lines.push("", "Estimates use inverse sampling weights. Dashes indicate fewer than 100 observed events.");
for (const window of windows) {
  lines.push(`- ${window.start} to ${window.end} · ${window.samples.length} samples`);
}
const markdown = lines.join("\n") + "\n";
process.stdout.write(markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
