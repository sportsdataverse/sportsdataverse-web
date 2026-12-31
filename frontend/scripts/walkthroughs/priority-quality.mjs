import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/quality#audit", { waitUntil: "networkidle" });
  assert.equal(await main.locator("#audit li").count(), 0);
  await main.locator("#audit").getByText(/flagged for review/).waitFor();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Save release audit (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  await main.getByText("Inspect publication history").press("Enter");
  await main.locator("#audit li").first().waitFor();
  assert.equal(rows.length, await main.locator("#audit li").count());
  assert.equal(rows.find(r => r[header.indexOf("slug")] === "nba-schedule" && r[header.indexOf("year")] === "2026")[header.indexOf("prior_year")], "2025");
  await main.locator("#audit li a").first().click();
  await page.waitForURL(/season=\d{4}#verify-title/);
}
