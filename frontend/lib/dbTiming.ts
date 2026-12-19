import type { MongoClient } from "mongodb";

type Operation = "pool.checkout" | "client.connect" | "packages.api" | "packages.directory" | "packages.count" | "warehouse.status";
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

/** Driver checkout duration includes queueing and opening a socket. No command tracing. */
export function monitorPool(client: MongoClient) {
  client.on("connectionCheckedOut", ({ durationMS }) =>
    recordDbTiming({ operation: "pool.checkout", outcome: "ok", elapsedMs: durationMS }));
  client.on("connectionCheckOutFailed", ({ durationMS, reason }) =>
    recordDbTiming({ operation: "pool.checkout", outcome: reason === "timeout" ? "timeout" : "error", elapsedMs: durationMS }));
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
