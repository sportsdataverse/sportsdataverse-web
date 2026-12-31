import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  await page.goto(base + "/data/practice", { waitUntil: "networkidle" });
  await main.getByText("Read page", { exact: true }).click();
  await main.getByText("Preview recovery").press("Enter");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: "Save recovery (CSV)", exact: true }).click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  const records = lines.map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(match => match[1].replaceAll('""', '"')));
  const [header, ...rows] = records;
  assert.ok(rows.length && rows.every(row => row.length === header.length));
  assert.deepEqual(rows.map(row => row[header.indexOf("action")]), ["Read", "Advance", "Read"]);
  await main.getByText("Take first recovery step").click();
  await main.getByText("Request history").click();
  await main.getByText("Rewind before request 1").click();
  assert.equal(await main.getByLabel("Offset", { exact: true }).inputValue(), "0");
}
