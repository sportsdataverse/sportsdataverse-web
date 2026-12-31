import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/availability?dataset=mbb-rosters&season=2025", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByText("How many rows could have gaps?").press("Enter");
  await main.getByText(/Rows with gaps · 14–16 of 15223/).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), main.getByText("Download row bounds (CSV)").click()]);
  const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 2);
  assert.match(lines[1], /"14","16","15207","15209","position_abbreviation"/);
  await main.getByText("How many rows could have gaps?").click();
  await main.getByText("Download row bounds (CSV)").waitFor({state:"detached"});
}
