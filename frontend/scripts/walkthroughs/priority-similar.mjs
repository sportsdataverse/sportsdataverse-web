import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/similar?team=MIA&match=BOS&profile=passing", { waitUntil: "networkidle" });
  const area = page.locator("#stability");
  await area.getByText(/BOS · Original rank/).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), area.getByText("Download match checks (CSV)").click()]);
  const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 4);
  assert.match(lines[1], /"BOS","passing".*"avgAssists"/);
  const winner = area.locator("li a").first();
  const team = await winner.innerText();
  await winner.press("Enter");
  await area.getByText(team + " · Original rank", { exact: false }).waitFor();
}
