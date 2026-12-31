import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/catalog?dataset=nba-team-stats&season=2025", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByLabel("Compare with").selectOption("2024");
  await main.getByText("Compare sample schemas").press("Enter");
  const [download] = await Promise.all([page.waitForEvent("download"), main.getByText("Download sample comparison (CSV)").click()]);
  const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 6);
  assert.match(lines[1], /"2024","2025","season","Integer","true"/);
  assert.match(lines[1], /team_season_stats_2024.csv/);
  await main.getByLabel("Compare with").selectOption("");
  await main.getByText("Compare sample schemas").waitFor({state:"detached"});
}
