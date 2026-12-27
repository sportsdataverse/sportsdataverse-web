const BASE = process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org";

export function ingestReady() {
  try {
    return Boolean(process.env.SDV_INGEST_KEY) && new URL(BASE).protocol === "https:";
  } catch {
    return false;
  }
}

/** Server-only, best effort. Do not forward the ingestion credential on redirect. */
export async function sendBatch(body: string) {
  if (!ingestReady()) return;
  try {
    await fetch(`${BASE}/v1/ingest`, {
      method: "POST",
      headers: { "content-type": "application/json", "X-SDV-Ingest-Key": process.env.SDV_INGEST_KEY! },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // An unavailable analytics sink must never interrupt a customer action.
  }
}
