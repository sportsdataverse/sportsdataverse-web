import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/lookup?team=Oklahoma+City+Thunder&exact=1&season=2025&opponent=Indiana+Pacers#results");
  await main.getByText("Results by final margin").press("Enter");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Save margin groups (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  assert.equal(rows.reduce((n, row) => n + Number(row[header.indexOf("net")]), 0), 46);
  assert.equal(rows.reduce((n, row) => n + Number(row[header.indexOf("games")]), 0), 9);
  await main.getByRole("link", { name: /^Latest in / }).first().click();
  await main.locator("#record").waitFor();
}
