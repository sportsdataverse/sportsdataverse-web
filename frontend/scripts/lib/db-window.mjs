// Only this projection may be archived. No paths, request IDs, driver details
// or log messages. Preserve the sampling weight for combining time windows.
const operations = new Set([
  "client.connect", "pool.checkout", "packages.api", "packages.directory", "packages.count", "projects.list", "warehouse.status",
]);

function sample({ operation, elapsedMs, outcome, sampleRate }) {
  if (!operations.has(operation) || !Number.isFinite(elapsedMs) || elapsedMs < 0 ||
      !Number.isFinite(sampleRate) || sampleRate <= 0 || sampleRate > 1 ||
      !["ok", "timeout", "error"].includes(outcome)) {
    throw new Error("Invalid database timing sample");
  }
  return { operation, elapsedMs, outcome, sampleRate };
}

function windowBounds({ start, end }) {
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (!(from < to)) throw new Error("Invalid log interval");
  return { start: new Date(from).toISOString(), end: new Date(to).toISOString() };
}

export async function readTimings(lines, capture) {
  const samples = [];
  const windows = [];
  let summary;
  let logCount = 0;
  for await (const line of lines) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error("Expected JSONL from Vercel or a timing snapshot");
    }
    if (row?.type === "db.latency.window") {
      windows.push({ ...windowBounds(row), samples: row.samples.map(sample) });
      continue;
    }
    if (row?.type === "summary") {
      if (summary || row.pagination?.hasMore !== false || row.excludedIntervals?.length !== 0) {
        throw new Error("Incomplete or paginated log window. Use a shorter interval.");
      }
      summary = row;
      continue;
    }
    if (row?.type === "error" || row?.data?.truncated) throw new Error("Failed or truncated log input");
    if (row?.type === "log") logCount++;
    if (!line.includes("db.latency")) continue;
    const message = row?.data?.message ?? row?.message ?? row;
    let event;
    try {
      event = typeof message === "string" ? JSON.parse(message) : message;
    } catch {
      throw new Error("Malformed database timing record");
    }
    if (event?.event === "db.latency") samples.push(sample(event));
  }

  if (windows.length) {
    if (summary || logCount || samples.length || capture) throw new Error("Combine snapshots separately from raw logs");
    windows.sort((a, b) => a.start.localeCompare(b.start));
    for (const [index, window] of windows.entries()) {
      if (index && window.start < windows[index - 1].end) throw new Error("Overlapping timing snapshots");
    }
    return { samples: windows.flatMap(window => window.samples), windows };
  }
  if (summary || logCount || capture) {
    if (!summary || summary.recordsReturned !== logCount || samples.length !== logCount) {
      throw new Error("Incomplete Vercel input. Filter to db.latency and include the final summary.");
    }
    windows.push({ ...windowBounds(summary.timeRange), samples });
  }
  return { samples, windows };
}
