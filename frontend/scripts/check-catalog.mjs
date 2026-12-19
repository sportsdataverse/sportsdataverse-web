// Read-only canary. Attribute Mongo latency separately from DNS, rendering and transfer.
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const base = process.argv[2] ?? "https://www.sportsdataverse.org";
const limit = 1000; // same slow-read boundary as dbTiming.ts
function report(message) {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + "\n");
}

async function check(path) {
  const start = performance.now();
  const res = await fetch(new URL(path, base), {
    signal: AbortSignal.timeout(15000), redirect: "error", cache: "no-store",
  });
  const body = await res.text();
  const elapsed = Math.round(performance.now() - start);
  const timing = res.headers.get("server-timing")?.match(/(?:^|,)\s*catalog;dur=(\d+)/i);
  const readMs = timing ? Number(timing[1]) : null;
  if (!res.ok) return { elapsed, readMs, result: `HTTP ${res.status}` };
  if (path === "/packages") {
    // A streamed error page can be HTTP 200 and still include the page heading.
    const ready = /<h3\b[^>]*>\s*sportsdataverse\s*<\/h3>/i.test(body) &&
      !body.includes("package directory is temporarily unavailable");
    return { elapsed, readMs, result: ready ? "ok" : "directory unavailable" };
  }
  const data = JSON.parse(body);
  const ready = data?.success && Array.isArray(data.message) &&
    data.message.some(pkg => pkg?.title === "sportsdataverse" && pkg.repoType === "Python");
  const result = !ready ? "missing public package" : readMs === null ? "missing read timing"
    : readMs >= limit ? "slow catalog read" : "ok";
  return { elapsed, readMs, result };
}

report("| Attempt | Route | HTTP + body (ms) | Catalog read (ms) | Result |");
report("|---|---|---:|---:|---|");
for (let attempt = 1; attempt <= 3; attempt++) {
  const checks = await Promise.all(["/api/packages", "/packages"].map(async path => {
    const { elapsed, readMs, result } = await check(path).catch(error => ({
      elapsed: null, readMs: null, result: error instanceof SyntaxError ? "invalid JSON" : "request failed",
    }));
    report(`| ${attempt} | ${path} | ${elapsed ?? "-"} | ${readMs ?? "-"} | ${result} |`);
    return result === "ok";
  }));
  if (checks.every(Boolean)) break;
  if (attempt === 3) process.exitCode = 1;
  else await sleep(10000);
}
