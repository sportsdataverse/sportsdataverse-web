import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/benchmarks?season=2026&team=BOS#stability");
  await main.getByText("Excluded · 75 more games required").waitFor();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Save threshold comparison (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  assert.deepEqual(rows.map(r => r[header.indexOf("teams")]), ["14", "14", "30"]);
  assert.equal(rows[0][header.indexOf("rank")], "");
  await main.getByRole("link", { name: /^Minimum 1 ·/ }).click();
  await main.getByText(/Places gained vs minimum 1/).waitFor();
}
