// db.latency samples slow and unsuccessful calls more heavily than fast successes.
// Use observed counts for failures and inverse sampling weights for estimates.
export function estimates(rows) {
  const sorted = rows.slice().sort((a, b) => a.elapsedMs - b.elapsedMs);
  const weight = events => events.reduce((sum, row) => sum + 1 / row.sampleRate, 0);
  const timeouts = sorted.filter(row => row.outcome === "timeout");
  const errors = sorted.filter(row => row.outcome === "error");
  const total = weight(sorted);
  const enough = sorted.length >= 100;
  function percentile(fraction) {
    if (!enough) return null;
    let cumulative = 0;
    return sorted.find(row => (cumulative += 1 / row.sampleRate) >= total * fraction).elapsedMs;
  }
  return {
    observed: sorted.length,
    estimatedCalls: sorted.length ? Math.round(total) : null,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    timeouts: timeouts.length,
    errors: errors.length,
    timeoutFraction: enough ? weight(timeouts) / total : null,
    failureFraction: enough ? (weight(timeouts) + weight(errors)) / total : null,
  };
}
