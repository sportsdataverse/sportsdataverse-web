import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/rosters", { waitUntil: "networkidle" });
  const section = page.locator("#overlap");
  await section.getByText(/Boston Celtics · Rank .*29.6%/).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), section.getByText("Download team overlap (CSV)").click()]);
  const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 31);
  assert.ok(lines.some(l => l.includes('"Boston Celtics","2025","2026","8","27"')));
  await section.getByText("Compare all teams by name overlap").press("Enter");
  await section.getByRole("link", {name:/Atlanta Hawks/}).click();
  await page.locator("#compare").getByText(/A · Atlanta Hawks/).waitFor();
}
