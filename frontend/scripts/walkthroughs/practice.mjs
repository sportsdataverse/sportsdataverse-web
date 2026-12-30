import assert from "node:assert/strict";

export default async function practice(page, base) {
  await page.goto(base + "/data/practice", { waitUntil: "networkidle" });
  const run = page.getByRole("region", { name: "Practice run" });
  const button = name => run.getByRole("button", { name, exact: true });
  const read = button("Read page");
  const offset = run.getByLabel("Offset", { exact: true });
  const limit = run.getByLabel("Limit", { exact: true });
  const download = async name => {
    const href = await run.getByRole("link", { name, exact: true }).getAttribute("href");
    return decodeURIComponent(href.slice(href.indexOf(",") + 1));
  };
  await limit.fill("0");
  assert.ok(await read.isDisabled());
  await button("Fit budget · 8 rows").click();
  await read.press("Enter");
  await read.click();
  assert.equal(await offset.inputValue(), "16");
  await read.click();
  await run.getByText(/429 · Two reads/).waitFor();
  assert.ok(await offset.isDisabled());
  await button("Advance and retry").click();
  assert.equal(await offset.inputValue(), "24");
  await read.click();
  await run.getByText(/Challenge complete/).waitFor();
  assert.equal((await download("Save games (CSV)")).split("\r\n").length, 31);
  const log = JSON.parse(await download("Save log (JSON)"));
  assert.deepEqual(log.entries.map(e => e.status), [200, 200, 429, 200, 200]);
  await button("Restart run").click();
  await page.getByRole("combobox", { name: "Team" }).selectOption("Harbor");
  await offset.fill("4");
  await read.click();
  assert.equal(await offset.inputValue(), "0");
  await button("Fit budget · 4 rows").click();
  await read.click();
  await run.getByText(/Challenge complete/).waitFor();
  await page.getByRole("checkbox", { name: /3 points/ }).check();
  assert.equal(await run.locator("a[download]").count(), 0);
  await run.getByText(/Collect 4 games in 2 calls/).waitFor();
}
