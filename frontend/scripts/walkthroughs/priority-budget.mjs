import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/budget?page=5000&retries=10#capacity");
  await main.getByText("Free row capacity").press("Enter");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Download job breakdown (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  assert.equal(rows[0][header.indexOf("combined_max_rows")], "14000");
  assert.equal(rows[0][header.indexOf("separate_max_rows")], "24000");
  await main.getByRole("link", { name: "Try Job A at 14,000 rows" }).click();
  await page.waitForURL(/j00=14000/);
}
