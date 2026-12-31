import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { recovery } from "./atlas-recovery.mjs";
import { capacityWindow } from "../lib/capacityWindow.ts";

export function pilotCapacity(input, now = Date.now()) {
  const window = capacityWindow(input, now);
  const { data, current, before, peakByServer } = window;
  const report = recovery(data, now);
  const threshold = report.threshold?.value;
  const reasons = [
    !window.complete && "Need complete baseline and pilot windows",
    !window.comparable && "Traffic outside comparison range",
    report.missingBuckets && "Sampling gap",
    !report.fresh && "No current observation",
    !threshold && "Warning threshold unavailable",
    threshold > data.limit && "Threshold exceeds the server limit",
    report.belowThresholdSeconds < 1800 && "Insufficient time below warning",
    threshold && peakByServer.some(n => n >= threshold) && "Warning reached in pilot window",
    window.start && data.alerts.some(at => Date.parse(at) >= Date.parse(window.start)) &&
      "Alert during or after the pilot window",
    !current.pilot && "No measured pilot calls",
    (!data.consumers.length || data.consumers.includes("unknown")) && "Unattributed consumers",
    !data.evidence && "No linked result",
  ].filter(Boolean);
  // The older incident diagnostic compares the first post-rollout window.
  // For a pilot, use the latest full window for both traffic and peaks.
  return {
    status: reasons.length ? "HOLD" : "REVIEW", reasons,
    start: window.start, end: window.end, coveredSeconds: window.coveredSeconds,
    activeIntervals: window.activeIntervals, before, current,
    consumerClasses: report.consumers, comparableTraffic: window.comparable,
    lastAlert: report.alerts.map(a => a.at).sort().at(-1),
    servers: peakByServer.map((peak, i) => ({
      server: i + 1, peak, toLimit: data.limit - peak,
      toWarning: threshold ? threshold - peak : null,
    })),
    capacity: reasons.length ? null : {
      evidence: data.evidence, threshold, limit: data.limit, servers: report.servers,
      intervalSeconds: report.intervalSeconds, lastSample: report.lastSample,
      belowThresholdSeconds: report.belowThresholdSeconds, peakByServer,
      pilotRequests: current.pilot, missingBuckets: report.missingBuckets,
      comparableTraffic: window.comparable,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.argv[2];
    if (process.argv.length !== 3) throw Error();
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 4194304) throw Error();
    const report = pilotCapacity(JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.capacity ? 0 : 1;
  } catch {
    console.error("Invalid monitoring export. See scripts/pilot-capacity.md.");
    process.exitCode = 2;
  }
}
