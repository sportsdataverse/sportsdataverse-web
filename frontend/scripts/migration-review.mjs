// Evaluate redacted metadata only. No connection strings, remote reads or rollout actions.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { poolBudget } from "../lib/poolBudget.ts";
import { recovery } from "./atlas-recovery.mjs";
import { migrationCheck } from "./migration-check.mjs";

const ordinal = z.number().int().positive().max(1000000);
const environment = z.enum(["production", "preview", "development"]);
const environments = environment.options;
const bindings = z.strictObject({
  // Canonical ordinals assigned by an operator across all projects, not per environment.
  rows: z.array(z.strictObject({
    environment, project: ordinal, runtime: ordinal, administrator: ordinal,
    // Independent denied cross-project read/write tests.
    deniedReads: z.array(environment), deniedWrites: z.array(environment),
  })).length(3),
  // All bindings of the production data source, including any branch overrides.
  scopes: z.array(z.array(environment).nonempty()).nonempty(),
});

export function isolation(input) {
  const { rows, scopes } = bindings.parse(input);
  const holds = [];
  if (new Set(rows.map(r => r.environment)).size !== 3) holds.push("environment coverage");
  if (new Set(rows.map(r => r.project)).size !== 3) holds.push("shared project");
  if (new Set(rows.flatMap(r => [r.runtime, r.administrator])).size !== 6) holds.push("shared role");
  if (scopes.some(scope => scope.length !== 1 || scope[0] !== "production")) holds.push("production scope");
  for (const row of rows) {
    const others = environments.filter(env => env !== row.environment);
    if (![row.deniedReads, row.deniedWrites].every(proof =>
      proof.length === others.length && others.every(env => proof.includes(env)))) {
      holds.push(row.environment + " cross-environment checks");
    }
  }
  return holds;
}

export function atlasReview(input, now = Date.now()) {
  const sample = recovery(input.metrics, now);
  const estimate = poolBudget(input.budget);
  const holds = [...sample.blockers];
  if (sample.servers !== estimate.members || sample.threshold?.value !== input.budget.warning)
    holds.push("budget does not match measurements");
  if (estimate.warningMargin <= 0) holds.push("peak client budget reaches warning");
  if (!sample.headroom?.length || sample.headroom.some(n => n <= input.budget.reserve))
    holds.push("measured connection reserve exhausted or unknown");
  if (input.budget.minutes < 30) holds.push("short client inventory");
  const active = estimate.contributions.filter(row => row.perMember > 0).map(row => row.role === "production" ? "web" : row.role);
  if (sample.consumers.length !== active.length || active.some(role => !sample.consumers.includes(role)))
    holds.push("consumer inventory differs");
  if (estimate.overlap > 0 || input.poolRetirementVerified !== true) holds.push("old clients unverified");
  if (input.openAlerts !== 0) holds.push("open or unknown alert count");
  return { holds, observedHeadroom: sample.headroom, projectedHeadroom: estimate.warningMargin };
}

export function review(input, now = Date.now()) {
  const atlas = atlasReview(input.atlas, now);
  const bindings = isolation(input.bindings);
  const restore = migrationCheck(input.restore);
  const holds = [...atlas.holds, ...bindings, ...restore.holds, ...restore.missing];
  return {
    status: holds.length ? "HOLD" : "REVIEW", holds,
    observedHeadroom: atlas.observedHeadroom, projectedHeadroom: atlas.projectedHeadroom,
    // Inventory, identity mapping, parity, rollback and owner sign-off remain separate.
    copyAuthorized: false, trafficAuthorized: false,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = review(JSON.parse(readFileSync(0, "utf8")));
    console.log(JSON.stringify(report));
    if (report.holds.length) process.exitCode = 2;
  } catch {
    console.error("HOLD - invalid or missing aggregate evidence");
    process.exitCode = 1;
  }
}
