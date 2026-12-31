import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { poolBudget } from "../lib/poolBudget.ts";

export function compareBudgets(input) {
  const baseline = poolBudget(input);
  function scenario(label, changes) {
    const report = poolBudget({ ...input, ...changes });
    return {
      label, status: report.status, savedPerMember: baseline.perMember - report.perMember,
      warningMargin: report.warningMargin, limitMargin: report.limitMargin,
    };
  }
  const smaller = role => ({
    ...input[role], pool: Math.min(2, baseline.contributions.find(c => c.role === role).pool),
  });
  const isolated = { ...input.preview, clients: 0, overlappingClients: 0 };
  const scenarios = [
    scenario("Web pools capped at two", { production: smaller("production"), preview: smaller("preview") }),
    scenario("Rollout drained", Object.fromEntries(baseline.contributions.map(({ role, clients, overlap, perClient }) =>
      [role, { ...input[role], clients: Math.max(clients, overlap / perClient), overlappingClients: 0 }]))),
  ];
  if (baseline.contributions.some(c => c.role !== "preview" && c.peak > 0)) {
    scenarios.push(scenario("Preview on separate cluster", { preview: isolated }));
    scenarios.push(scenario("Separate preview and smaller production pool", { preview: isolated, production: smaller("production") }));
  }
  return { ...baseline, scenarios, measured: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.argv[2];
    const info = statSync(file);
    if (process.argv.length !== 3 || !info.isFile() || info.size > 65536) throw new Error();
    const report = compareBudgets(JSON.parse(readFileSync(file, "utf8")));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "HOLD" ? 1 : 0;
  } catch {
    console.error("Expected one small JSON file with aggregate client counts and limits.");
    process.exitCode = 2;
  }
}
