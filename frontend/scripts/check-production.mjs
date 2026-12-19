// External watchdog entry point. Always run both production probes even if
// GitHub is unavailable or the schedule is stale. No login or writes.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const failed = [];
for (const [name, file] of [
  ["schedule", "check-catalog-schedule.mjs"],
  ["catalog", "check-catalog.mjs"],
  ["platform", "check-platform-live.mjs"],
]) {
  const script = fileURLToPath(new URL(file, import.meta.url));
  const { status, error } = spawnSync(process.execPath, [script], { stdio: "inherit", timeout: 90000 });
  if (status !== 0 || error) failed.push(name);
}
if (failed.length) {
  console.error("Failed production checks:", failed.join(", "));
  process.exitCode = 1;
} else {
  console.log("Production schedule, catalog and guest access checks passed.");
}
