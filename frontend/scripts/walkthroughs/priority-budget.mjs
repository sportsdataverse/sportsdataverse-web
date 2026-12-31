import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  const main = page.locator("main");
  const response = await page.goto(base + "/data/budget", { waitUntil: "networkidle" });
  const count = () => page.locator("*").count();
  const html = gzipSync(await response.body()).byteLength;
  const closed = await count();
  const csv = () => main.locator("a[download='api-job-budget.csv']").getAttribute("href");
  const expected = await csv();
  const links = main.locator("article a[href*='plan=']");
  const plans = await links.evaluateAll(nodes => nodes.map(node => node.href));
  assert.ok(plans.length >= 6);
  const expanded = {};
  for (const url of plans) {
    await page.goto(url, { waitUntil: "networkidle" });
    const plan = new URL(url).searchParams.get("plan");
    assert.equal(await main.locator("article li").count(), 3);
    assert.equal(await main.locator("#" + plan + " li").count(), 3);
    assert.equal(await csv(), expected);
    expanded[plan] = await count();
  }
  console.log("Budget elements and gzip bytes", { closed, expanded, html });
  await page.goto(base + "/data/budget?page=5000&retries=10#capacity");
  await main.getByText("Free row capacity").press("Enter");
  await main.getByText("Hide Free row capacity").press("Enter");
  await main.getByText("Free row capacity", { exact: true }).press("Enter");
  await main.getByText("Hide Free row capacity").waitFor();
  assert.equal(await main.getByLabel(/Retry allowance/).inputValue(), "10");
  assert.equal(await main.getByLabel(/Reserve both/).inputValue(), "10");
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
  await page.waitForSelector("#free-0:focus");
}
