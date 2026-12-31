import type { MongoClient } from "mongodb";

type Operation = "pool.checkout" | "client.connect" | "packages.api" | "packages.directory" | "packages.count" | "projects.list" | "warehouse.status";
type Outcome = "ok" | "error" | "timeout";
type Measurement = {
  operation: Operation;
  outcome: Outcome;
  elapsedMs: number;
  connectMs?: number;
  budgetMs?: number;
};

const FAST_SAMPLE_RATE = 0.05;

/** A small sample of the healthy path and every slow or failed request.
 * Never include driver messages, addresses, filters, user IDs or documents. */
export function recordDbTiming({ operation, outcome, elapsedMs, connectMs, budgetMs }: Measurement) {
  const slow = elapsedMs >= (operation === "pool.checkout" ? 100 : 1000);
  const sampleRate = slow || outcome !== "ok" ? 1 : FAST_SAMPLE_RATE;
  if (sampleRate < 1 && Math.random() >= sampleRate) return;
  const event = {
    event: "db.latency", operation, outcome, slow, sampleRate, budgetMs,
    elapsedMs: Math.round(elapsedMs),
    ...(connectMs === undefined ? {} : {
      connectMs: Math.round(connectMs),
      queryMs: Math.round(Math.max(0, elapsedMs - connectMs)),
    }),
  };
  if (outcome === "error") console.error(JSON.stringify(event));
  else if (outcome === "timeout" || slow) console.warn(JSON.stringify(event));
  else console.info(JSON.stringify(event));
}

const monitored = new WeakSet<MongoClient>();
const PRESSURE_INTERVAL_MS = 60_000;

/** One summary across a client's server pools. Keep latency sampling independent.
 * Checkout starts can be cancelled without a failure event, so count loans
 * and returns directly instead of estimating queue depth from starts. */
export function monitorPool(client: MongoClient) {
  if (monitored.has(client)) return;
  monitored.add(client);
  let checkedOut = 0;
  let since = performance.now();
  let nextReport = since;
  const counts = () => ({
    peakCheckedOut: checkedOut, created: 0, closed: 0, idleClosed: 0,
    clears: 0, checkoutTimeouts: 0, checkoutErrors: 0,
  });
  let stats = counts();
  function reportPressure() {
    if (!stats.clears && !stats.checkoutTimeouts && !stats.checkoutErrors) return;
    const now = performance.now();
    if (now < nextReport) return;
    console.warn(JSON.stringify({
      event: "db.pool.pressure", windowMs: Math.round(now - since), checkedOut, ...stats,
    }));
    stats = counts();
    since = now;
    nextReport = now + PRESSURE_INTERVAL_MS;
  }

  client.on("connectionCreated", () => { stats.created++; });
  client.on("connectionClosed", ({ reason }) => {
    stats.closed++;
    if (reason === "idle") stats.idleClosed++;
  });
  client.on("connectionPoolCleared", () => {
    stats.clears++;
    reportPressure();
  });
  client.on("connectionCheckedIn", () => { checkedOut = Math.max(0, checkedOut - 1); });
  client.on("connectionCheckedOut", ({ durationMS }) => {
    checkedOut++;
    stats.peakCheckedOut = Math.max(checkedOut, stats.peakCheckedOut);
    reportPressure();
    recordDbTiming({ operation: "pool.checkout", outcome: "ok", elapsedMs: durationMS });
  });
  client.on("connectionCheckOutFailed", ({ durationMS, reason }) => {
    const timeout = reason === "timeout";
    if (timeout) stats.checkoutTimeouts++;
    else stats.checkoutErrors++;
    reportPressure();
    recordDbTiming({ operation: "pool.checkout", outcome: timeout ? "timeout" : "error", elapsedMs: durationMS });
  });
}

export async function measureDb<T>(operation: "client.connect" | "warehouse.status", read: () => Promise<T>) {
  const start = performance.now();
  let outcome: Outcome = "error";
  try {
    const result = await read();
    outcome = "ok";
    return result;
  } finally {
    recordDbTiming({ operation, outcome, elapsedMs: performance.now() - start });
  }
}
