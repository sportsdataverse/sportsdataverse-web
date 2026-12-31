import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/fields?dataset=nba-schedule", { waitUntil: "networkidle" });
  await main.getByLabel("Season pair").selectOption({ label: "2024 to 2026" });
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Save coverage changes (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  assert.equal(rows.length, 6);
  assert.ok(rows.every(r => r[header.indexOf("from")] === "2024" && r[header.indexOf("to")] === "2026"));
  await main.getByLabel("Key components only").check();
  await main.getByText("Field coverage changes").scrollIntoViewIfNeeded();
}
