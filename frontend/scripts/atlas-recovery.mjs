// Feed only de-identified, synchronized bucket maxima from the Atlas chart.
// No network, credentials or raw logs. See atlas-recovery.md.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function valid(condition) {
  if (!condition) throw new Error("Invalid monitoring input. See scripts/atlas-recovery.md.");
}
const count = n => Number.isSafeInteger(n) && n >= 0;
function time(value) {
  valid(typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value));
  const ms = Date.parse(value);
  valid(Number.isFinite(ms) && stamp(ms) === value);
  return ms;
}
const stamp = ms => new Date(ms).toISOString().replace(".000Z", "Z");
function total(rows, key) {
  const value = rows.reduce((sum, r) => sum + r[key], 0);
  valid(count(value));
  return value;
}
const maximum = values => values.reduce((a, b) => Math.max(a, b), 0);

export function recovery(input, now = Date.now()) {
  const { rollout, alerts, threshold, intervalSeconds, servers, buckets, consumers } = input;
  const deploy = time(rollout);
  valid(Array.isArray(alerts) && alerts.length > 0 && deploy <= now);
  valid(count(servers) && servers >= 1 && servers <= 100);
  valid(count(intervalSeconds) && intervalSeconds >= 1 && intervalSeconds <= 900);
  const step = intervalSeconds * 1000;
  valid(threshold === null || (threshold.unit === "connections" && count(threshold.value) && threshold.value > 0));
  valid(Array.isArray(consumers) && consumers.every(c => ["web", "worker", "preview", "api", "other", "unknown"].includes(c)));
  valid(Array.isArray(buckets) && buckets.length <= 100000);
  const rows = buckets.map(b => {
    const end = time(b.end);
    valid(end <= now && count(b.production) && count(b.preview));
    valid(Array.isArray(b.maxima) && b.maxima.length === servers && b.maxima.every(count));
    return { end, production: b.production, preview: b.preview, maxima: b.maxima, peak: maximum(b.maxima) };
  }).sort((a, b) => a.end - b.end);
  let gaps = 0;
  for (let i = 1; i < rows.length; i++) {
    const delta = rows[i].end - rows[i-1].end;
    valid(delta >= step && delta % step === 0);
    gaps += delta / step - 1;
  }
  // Exclude any bucket spanning deployment. Compare adjacent equal durations.
  const before = rows.filter(r => r.end <= deploy);
  const after = rows.filter(r => r.end - step >= deploy);
  const size = Math.min(before.length, after.length);
  function window(group) {
    if (!group.length || group.at(-1).end - group[0].end !== step * (group.length - 1)) return null;
    return {
      start: stamp(group[0].end - step), end: stamp(group.at(-1).end),
      production: total(group, "production"), preview: total(group, "preview"),
      peakByServer: Array.from({ length: servers }, (_, i) => maximum(group.map(r => r.maxima[i]))),
      peak: maximum(group.map(r => r.peak)),
    };
  }
  const pre = size ? window(before.slice(-size)) : null, post = window(after.slice(0, size));
  const aligned = pre && post && deploy - time(pre.end) < step && time(post.start) - deploy < step;
  const similar = aligned && pre.production > 0 && ["production","preview"].every(k =>
    Math.abs(post[k] - pre[k]) <= pre[k] * 0.1);
  const last = after.at(-1);
  const alertTimes = alerts.map(time);
  valid(alertTimes.every(at => at <= now));
  const latestAlert = alertTimes.reduce((a, b) => Math.max(a, b));
  // Recovery must include the most recent traffic, not just the first
  // comparable buckets after rollout. Never count a partial alert bucket.
  const required = Math.ceil(1800000 / step);
  const baseline = before.length >= required ? window(before.slice(-required)) : null;
  const recent = after.length >= required ? window(after.slice(-required)) : null;
  const currentTraffic = Boolean(baseline && recent && baseline.production > 0 &&
    ["production", "preview"].every(k =>
      Math.abs(recent[k] - baseline[k]) <= baseline[k] * 0.1));
  const blockers = [];
  let sustained = 0, quiet = 0;
  for (let i = after.length - 1; i >= 0; i--) {
    const r = after[i];
    if (r.end !== last.end - (after.length - 1 - i) * step) break;
    if (threshold && r.peak < threshold.value && sustained === last.end - r.end) sustained += step;
    if (!r.production && !r.preview && quiet === last.end - r.end) quiet += step;
  }
  const burst = after[after.length - quiet / step - 1];
  const fresh = Boolean(last && now - last.end <= step * 2);
  if (!threshold) blockers.push("missing threshold");
  if (!fresh) blockers.push("stale or missing sample");
  if (!aligned || !currentTraffic) blockers.push("incomplete or unmatched traffic");
  if (!consumers.length || consumers.includes("unknown")) blockers.push("unverified consumers");
  if (gaps) blockers.push("missing samples");
  if (!recent || time(recent.start) < latestAlert) blockers.push("insufficient time after alert");
  if (sustained < 1800000) blockers.push("insufficient time below threshold");
  const headroom = recent && threshold
    ? recent.peakByServer.map(peak => threshold.value - peak) : null;
  return {
    blockers, recent, headroom, currentTraffic,
    rollout, alerts: alerts.map(at => ({ at, secondsFromRollout: (time(at) - deploy) / 1000 })),
    consumers: [...new Set(consumers)], servers, intervalSeconds,
    threshold: threshold && { unit: "connections", value: threshold.value },
    lastSample: last ? stamp(last.end) : null, missingBuckets: gaps, fresh,
    before: pre, after: post, comparableTraffic: Boolean(similar),
    peakChange: similar ? post.peak - pre.peak : null,
    quietSeconds: quiet / 1000,
    quietPeakChange: quiet && burst && burst.end === last.end - quiet && burst.production + burst.preview > 0
      ? last.peak - burst.peak : null,
    belowThresholdSeconds: sustained / 1000,
    // A candidate needs manual confirmation including traffic mix and shared clients.
    status: blockers.length === 0 ? "review recovery" : "open",
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(recovery(JSON.parse(readFileSync(0,"utf8"))), null, 2));
  } catch {
    console.error("Unable to read monitoring summary. Check scripts/atlas-recovery.md.");
    process.exitCode = 1;
  }
}
