import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/weights?season=2025&team=MIA&avgPoints=5&avgTurnovers=-3&fieldGoalPct=1", {waitUntil:"networkidle"});
  const checks = page.locator("#steps");
  await checks.getByText(/of 4 checks/).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), checks.getByText("Download weight changes (CSV)").click()]);
  const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 5);
  assert.ok(lines.some(l => l.includes('"avgTurnovers","-3","-4"')));
  await checks.getByText("Inspect and apply a change").press("Enter");
  await checks.getByRole("link", { name: /Turnovers per game · -3 → -4/ }).click();
  await page.waitForURL(/avgTurnovers=-4/);
  assert.equal(await page.locator('select[name="avgTurnovers"]').inputValue(), "-4");
}
