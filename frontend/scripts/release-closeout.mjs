// Read-only release accounting. Never inspect logs, deployment secrets or PR-supplied URLs.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

function requireSha(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{40}$/.test(value)) throw Error("Expected a full revision");
  return value;
}

function githubCheck(id) {
  return JSON.parse(execFileSync("gh", ["api", "repos/sportsdataverse/sportsdataverse-web/check-runs/" + id],
    { encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "pipe"] }));
}

export function refreshChecks(receipt, lookup) {
  const seen = new Set();
  return receipt.checks.map(check => {
    if (!Number.isSafeInteger(check.id) || check.id <= 0 || seen.has(check.id)) throw Error("Invalid check ID");
    seen.add(check.id);
    if (check.head !== receipt.head) throw Error("Stale check");
    if (check.status === "completed" || !lookup) return check;
    const run = lookup(check.id);
    if (run.id !== check.id || run.head_sha !== receipt.head || run.name !== check.name) {
      throw Error("Check does not match the reviewed revision");
    }
    return { ...check, status: run.status, conclusion: run.conclusion };
  });
}

function measurements(report, receipt, priorities) {
  const { head, base, summary } = report;
  if (requireSha(head) !== receipt.head) throw Error("Unexpected lab revision");
  const baseline = base == null ? "unknown" : requireSha(base) === receipt.base ? "matched" : "changed";
  const pages = summary.routes.map(route => {
    const warnings = summary.warnings?.[route] ?? null;
    const priority = Object.hasOwn(priorities, route) ? priorities[route] : null;
    if (priority !== null && !/^W[1-9]\d*$/.test(priority)) throw Error("Expected a ranked follow-up");
    const devices = summary.presets.map(device => {
      const runs = summary.results?.[route]?.[device];
      const pairs = ["lcp", "dom", "htmlKb", "jsKb"].map(key => {
        const read = side => {
          const median = runs?.[side]?.[key]?.median;
          return Number.isFinite(median) ? median : null;
        };
        return [key, { before: read("base"), after: read("head") }];
      });
      return { device, ...Object.fromEntries(pairs) };
    });
    return { route, devices, warnings, followUp: warnings?.length ? priority ?? "unassigned" : null };
  });
  return { id: report.id, base: base ?? null, baseline, pages, incomplete: !!summary.failures?.length };
}

export function releaseCloseout(input, { lookup, now = Date.now() } = {}) {
  const { receipt, merge, production, lastVerified, reports = [], priorities = {} } = input;
  requireSha(receipt.head);
  requireSha(receipt.base);
  requireSha(merge);
  const checks = refreshChecks(receipt, lookup);
  const matches = production?.state === "success" && requireSha(production.sha) === merge;
  const tested = lastVerified != null && requireSha(lastVerified.sha) === merge;
  // A different revision alone may be a rollback. Only report supersession with ancestry evidence.
  const newer = tested && production?.state === "success" && production.supersedes === merge;
  const deployment = matches ? "matched" : newer ? "superseded" : "unconfirmed";
  const sampled = tested ? Date.parse(lastVerified.at) : NaN;
  const ageSeconds = Number.isFinite(sampled) && sampled <= now ? Math.floor((now - sampled) / 1000) : null;
  const attempts = new Map();
  for (const report of reports) {
    if (!Number.isSafeInteger(report.id) || report.id <= 0) throw Error("Invalid report attempt ID");
    attempts.set(report.id, measurements(report, receipt, priorities));
  }
  return {
    release: merge, receipt, checks, pending: checks.filter(c => c.status !== "completed").map(c => c.id),
    production: production ?? null, deployment, lastVerified: tested ? lastVerified : null, ageSeconds,
    attempts: [...attempts.values()],
  };
}

if (import.meta.main) {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const lookup = process.argv.includes("--refresh") ? githubCheck : undefined;
  console.log(JSON.stringify(releaseCloseout(input, { lookup }), null, 2));
}
