// Run outside GitHub Actions so a stalled scheduler cannot hide itself.
// Use creation time: re-running an old job must not refresh the heartbeat.
import { catalogSchedule } from "./lib/catalog-schedule.mjs";

const workflow = "sportsdataverse/sportsdataverse-web/actions/workflows/catalog-health.yml";
const url = `https://api.github.com/repos/${workflow}/runs?event=schedule&status=completed&per_page=2`;

async function checkSchedule() {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`GitHub run history returned HTTP ${response.status}`);
  const { workflow_runs: runs } = await response.json();
  const { latest, fresh, failed, healthy } = catalogSchedule(runs);
  console.log(`Completed scheduled runs within 90 minutes: ${fresh}/2`);
  for (const run of latest) {
    console.log(`${run.created_at} ${run.conclusion} ${run.html_url}`);
  }
  if (healthy) {
    console.log("Catalog schedule healthy.");
    return;
  }
  if (failed) console.error("A recent scheduled run did not succeed.");
  if (fresh < 2) console.error("Missing or stale scheduled runs.");
  console.error(`Expected two consecutive scheduled successes in the last 90 minutes. See https://github.com/${workflow}`);
  process.exitCode = 1;
}

checkSchedule().catch(error => {
  console.error("Catalog schedule unknown.", error.message, `https://github.com/${workflow}`);
  process.exitCode = 1;
});
