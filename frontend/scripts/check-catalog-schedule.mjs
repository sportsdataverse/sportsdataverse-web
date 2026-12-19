// Run outside GitHub Actions so a stalled scheduler cannot hide itself.
// Use creation time: re-running an old job must not refresh the heartbeat.
const workflow = "sportsdataverse/sportsdataverse-web/actions/workflows/catalog-health.yml";
const url = `https://api.github.com/repos/${workflow}/runs?event=schedule&status=completed&per_page=2`;
const maxAgeMinutes = 90;

async function checkSchedule() {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`GitHub run history returned HTTP ${response.status}`);
  const { workflow_runs: runs } = await response.json();
  for (const run of runs) {
    console.log(`${run.created_at} ${run.conclusion} ${run.html_url}`);
  }
  const now = Date.now();
  const healthy = runs.length === 2 && runs.every(run => {
    const age = (now - Date.parse(run.created_at)) / 60000;
    return run.event === "schedule" && run.conclusion === "success" && age >= 0 && age <= maxAgeMinutes;
  });
  if (!healthy) {
    throw new Error(`Expected two consecutive scheduled successes in the last ${maxAgeMinutes} minutes. See https://github.com/${workflow}`);
  }
  console.log("Catalog schedule healthy.");
}

checkSchedule().catch(error => {
  console.error("Catalog schedule check failed.", error.message);
  process.exitCode = 1;
});
