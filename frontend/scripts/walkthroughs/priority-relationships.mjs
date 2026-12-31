import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/relationships?season=2026&team=MIA#sensitivity");
  await main.getByText("Remove two teams · 91 scenarios").press("Enter");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Save sensitivity checks (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  assert.equal(rows.length, 105);
  assert.equal(rows.filter(r => r[header.indexOf("remaining")] === "12").length, 91);
  await main.locator("#sensitivity").getByRole("link", { name: /^Focus on / }).first().click();
  await page.waitForURL(/#results$/);
}
