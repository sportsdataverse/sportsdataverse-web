// Feed Vercel runtime JSONL (or raw db.latency messages) via stdin.
// Aggregate only fixed event fields. Never echo log messages or request details.
import { createInterface } from "node:readline";
import { appendFileSync } from "node:fs";

const groups = new Map();
const ops = new Set(["client.connect", "pool.checkout", "packages.api", "packages.directory", "packages.count", "warehouse.status"]);
let invalid = 0;
for await (const line of createInterface({ input: process.stdin })) {
  if (!line.includes("db.latency")) continue;
  try {
    const row = JSON.parse(line);
    const message = row.data?.message ?? row.message ?? row;
    const event = typeof message === "string" ? JSON.parse(message) : message;
    if (event.event !== "db.latency") continue;
    const { operation, elapsedMs, sampleRate, outcome } = event;
    if (!ops.has(operation) || !Number.isFinite(elapsedMs) || elapsedMs < 0 ||
        !Number.isFinite(sampleRate) || sampleRate <= 0 || sampleRate > 1 ||
        !["ok", "timeout", "error"].includes(outcome)) {
      invalid++;
      continue;
    }
    if (!groups.has(operation)) groups.set(operation, []);
    groups.get(operation).push({ elapsedMs, weight: 1 / sampleRate, outcome });
  } catch {
    invalid++;
  }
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
if (!groups.size || invalid) {
  lines.push(`Incomplete input. Found ${groups.size} operations and ${invalid} unparseable timing records.`);
  process.exitCode = 1;
}
const markdown = lines.join("\n") + "\n";
process.stdout.write(markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
