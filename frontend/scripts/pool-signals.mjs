// Offline input only. Project approved timing snapshots into an aggregate
// incident record. Never echo raw input, region names or parser errors.
import { createInterface } from "node:readline";
import { readTimings } from "./lib/db-window.mjs";
import { estimates } from "./lib/db-estimates.mjs";

function requireValid(value) {
  if (!value) throw new Error("Invalid evidence");
}

function count(n) {
  requireValid(Number.isSafeInteger(n) && n >= 0);
  return n;
}

function utc(value) {
  requireValid(typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value));
  const time = new Date(value).toISOString();
  requireValid(value === time || value === time.replace(".000Z", "Z"));
  return time;
}

function compareReads(pairs) {
  requireValid(Array.isArray(pairs));
  const matched = pairs.filter(({ packageRegion, staticRegion }) =>
    typeof packageRegion === "string" && packageRegion.trim() && packageRegion === staticRegion);
  const differences = matched.map(({ packageMs, staticMs }) => {
    requireValid([packageMs, staticMs].every(n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER));
    return packageMs - staticMs;
  }).sort((a, b) => a - b);
  const n = matched.length;
  const medianDeltaMs = n ? (differences[Math.floor((n - 1) / 2)] + differences[Math.floor(n / 2)]) / 2 : null;
  return { matched: n, excluded: pairs.length - n, medianDeltaMs };
}

function coldStarts(cold) {
  if (cold === undefined) return null;
  const attempts = count(cold.connectionAttempts);
  const runtimes = count(cold.coldRuntimes);
  return { attempts, runtimes, attemptsPerColdRuntime: runtimes ? attempts / runtimes : null };
}

function churn(sockets) {
  if (sockets === undefined) return null;
  const { created, closed, idleClosed } = sockets;
  requireValid(count(idleClosed) <= count(closed));
  return { created: count(created), closed, idleClosed };
}

// Check an isolated staging burst separately from general application churn.
// The paired counts cover only sockets created for that burst.
function retirement(sample, start, end) {
  if (sample === undefined) return null;
  const { burst, environment } = sample;
  const lastReturn = utc(burst.lastReturn);
  const observedUntil = utc(burst.observedUntil);
  const idleLimitMs = count(burst.idleLimitMs);
  const created = count(burst.created);
  const idleClosed = count(burst.idleClosed);
  requireValid(environment === "staging" && start <= lastReturn && lastReturn < observedUntil &&
    observedUntil <= end && created > 0 && idleClosed <= created && idleLimitMs > 0);
  const elapsedMs = Date.parse(observedUntil) - Date.parse(lastReturn);
  return { lastReturn, observedUntil, idleLimitMs, created, idleClosed,
    allRetired: elapsedMs > idleLimitMs ? idleClosed === created : null };
}

async function report(lines) {
  const rows = [];
  for await (const line of lines) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    requireValid(row.type === "db.latency.window");
    rows.push({ ...row, start: utc(row.start), end: utc(row.end) });
  }
  requireValid(rows.length > 0);
  rows.sort((a, b) => a.start.localeCompare(b.start));
  const { windows } = await readTimings(rows.map(row => JSON.stringify(row)), false);
  const questions = new Set(["Do Atlas measurements independently confirm recovery?"]);
  const records = [];
  for (const [index, { start, end, samples }] of windows.entries()) {
    const row = rows[index];
    requireValid(samples.every(s => [0.05, 1].includes(s.sampleRate) && s.elapsedMs <= Number.MAX_SAFE_INTEGER));
    const checkout = estimates(samples.filter(s => s.operation === "pool.checkout"));
    const starts = coldStarts(row.cold);
    const sockets = churn(row.sockets);
    const reads = compareReads(row.pairedReads ?? []);
    const idle = retirement(row.retirement, start, end);
    const prior = records.at(-1);
    const intervalMs = Date.parse(end) - Date.parse(start);
    const aligned = prior && prior.end === start && prior.intervalMs === intervalMs;
    const churnChange = aligned && prior.sockets && sockets ? {
      created: sockets.created - prior.sockets.created,
      closed: sockets.closed - prior.sockets.closed,
    } : null;
    if (checkout.medianMs === null) questions.add("Can we obtain at least 100 checkout observations per window?");
    if (!starts?.runtimes) questions.add("Are full cold runtime and connection attempt counts available?");
    if (!churnChange && (prior || windows.length === 1)) questions.add("Are contiguous equal-duration socket counters available?");
    if (!reads.matched) questions.add("Can we pair package and static reads in the same region?");
    if (!idle?.allRetired) questions.add("Did all test sockets retire after the idle limit in staging?");
    records.push({ start, end, intervalMs, checkout, cold: starts, sockets, churnChange, reads, idle });
  }
  return { type: "db.pool.signals", windows: records, questions: [...questions] };
}

try {
  const result = await report(createInterface({ input: process.stdin }));
  process.stdout.write(JSON.stringify(result) + "\n");
} catch {
  console.error("Pool report unavailable. Supply approved, non-overlapping UTC timing snapshots and valid counters.");
  process.exitCode = 1;
}
