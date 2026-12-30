import assert from "node:assert/strict";

// Inspect a measured gap, then check why another season cannot be compared.
export default async function availability(page, base) {
  await page.goto(base + "/data/availability?dataset=mbb-rosters&season=2025&field=full_name", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("heading", { level: 2, name: /Field coverage/i }).waitFor();
  const resources = await page.evaluate(async () => {
    await document.fonts.ready;
    return performance.getEntriesByType("resource").map(entry => new URL(entry.name).pathname);
  });
  assert.ok(!resources.some(path => /BarlowCondensed[-_]600/i.test(path)), "Coverage fetched the extra semibold font");
  assert.ok(!resources.some(path => /Inter[-_]var/i.test(path)), "Coverage fetched the full Inter body face");
  const pick = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await pick("Coverage status", "Partial");
  const table = main.locator("table");
  const summaries = table.locator("summary");
  assert.match(await summaries.getAttribute("aria-label"), /full_name, 2025.*Partial/);
  await summaries.press("Enter");
  await main.getByText(/15,221 of 15,223 rows populated/).scrollIntoViewIfNeeded();
  for (const [label, route] of [["Open 2025 release", "catalog"], ["Check 2025 quality", "quality"]]) {
    assert.equal(await table.getByRole("link", { name: label }).getAttribute("href"),
      "/data/" + route + "?dataset=mbb-rosters&season=2025");
  }
  await page.waitForTimeout(900);
  await pick("Compare with", "2026");
  await main.getByText(/Comparison unavailable vs 2026/).scrollIntoViewIfNeeded();
  assert.equal(await table.locator("details[open]").count(), 0);
  await page.waitForTimeout(900);
  await main.getByRole("button", { name: "Clear filters" }).click();
  const fields = await table.locator("tbody tr").count();
  const seasons = await table.locator("thead th").count() - 1;
  const cells = fields * seasons;
  assert.ok(cells > 0);
  assert.equal(await summaries.count(), cells);
  assert.equal(await table.locator("a").count(), 0);
  // Allow four row labels/wrappers, five elements per closed cell, plus headers and a little headroom.
  assert.ok(await table.locator("*").count() <= 4 * fields + 5 * cells + seasons + 15, "Coverage table DOM budget exceeded");
  const gaps = main.getByRole("button", { name: /^Gaps / });
  await gaps.press("Space");
  assert.equal(await gaps.getAttribute("aria-pressed"), "true");
  await pick("Order fields", "lowest");
  await page.waitForURL(url => url.searchParams.get("order") === "lowest" && url.searchParams.get("status") === "Gaps");
  const values = await summaries.allTextContents();
  assert.ok(values.length && values.every(value => /Partial|Missing/.test(value)));
  assert.equal(await gaps.textContent(), "Gaps " + values.length);
  await pick("Order fields", "missing");
  const minimum = main.getByRole("textbox", { name: "Minimum missing" });
  const amounts = values.map(value => {
    const match = value.match(/([\d,]+) missing$/);
    assert.ok(match);
    return Number(match[1].replaceAll(",", ""));
  });
  const largest = Math.max(...amounts);
  await minimum.fill(String(largest));
  await page.waitForURL(url => url.searchParams.get("order") === "missing" && url.searchParams.get("minMissing") === String(largest));
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await minimum.inputValue(), String(largest));
  assert.equal(await summaries.count(), amounts.filter(value => value === largest).length);
  await summaries.first().scrollIntoViewIfNeeded();
  assert.equal(await gaps.getAttribute("aria-pressed"), "true");
  await page.waitForTimeout(800);
  await minimum.fill(String(largest + 1));
  assert.equal(await summaries.count(), 0);
  assert.ok(await main.getByRole("button", { name: "Download coverage CSV" }).isDisabled());
  await main.getByRole("button", { name: "Clear minimum" }).press("Enter");
  assert.equal(await summaries.count(), values.length);
  assert.equal(await minimum.inputValue(), "");
  await gaps.click();
  assert.equal(await gaps.getAttribute("aria-pressed"), "false");
  await pick("Coverage status", "Unknown");
  await summaries.first().click();
  await main.getByText("No public release for this season.").first().scrollIntoViewIfNeeded();
  assert.equal(await table.locator("a").count(), 0);
  await page.waitForTimeout(900);

  await main.getByRole("button", { name: "Clear filters" }).click();
  const shortcut = main.getByRole("button", { name: /^Compare \d+ vs \d+$/ });
  const [, season, , baseline] = (await shortcut.innerText()).split(" ");
  await shortcut.press("Enter");
  const swap = main.getByRole("button", { name: "Swap seasons" });
  assert.ok(await swap.evaluate(button => button === document.activeElement));
  await pick("Order fields", "drop");
  await pick("Coverage change", "unknown");
  await page.waitForURL(url => url.searchParams.get("change") === "unknown" && url.searchParams.get("order") === "drop");
  await page.reload({ waitUntil: "networkidle" });
  await table.getByText(/Comparison unavailable/).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await swap.press("Enter");
  await page.waitForURL(url => url.searchParams.get("season") === baseline && url.searchParams.get("compare") === season);
  const selection = name => main.getByRole("combobox", { name, exact: true }).inputValue();
  assert.equal(await selection("Season"), baseline);
  assert.equal(await selection("Compare with"), season);
  await pick("Coverage change", "same");
  await table.getByText(/No change vs/).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await pick("Compare with", "");
  assert.equal(await selection("Order fields"), "");
  assert.equal(await main.getByRole("combobox", { name: "Coverage change" }).count(), 0);
}
