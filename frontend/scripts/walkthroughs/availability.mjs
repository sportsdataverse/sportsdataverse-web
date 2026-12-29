import assert from "node:assert/strict";

// Inspect a measured gap, then check why another season cannot be compared.
export default async function availability(page, base) {
  await page.goto(base + "/data/availability?dataset=mbb-rosters&season=2025&field=full_name", { waitUntil: "networkidle" });
  const main = page.locator("main");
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
  await gaps.click();
  assert.equal(await gaps.getAttribute("aria-pressed"), "true");
  await pick("Order fields", "lowest");
  await page.waitForURL(url => url.searchParams.get("order") === "lowest" && url.searchParams.get("status") === "Gaps");
  const values = await summaries.allTextContents();
  assert.ok(values.length && values.every(value => /Partial|Missing/.test(value)));
  assert.equal(await gaps.textContent(), "Gaps " + values.length);
  await gaps.click();
  assert.equal(await gaps.getAttribute("aria-pressed"), "false");
  await pick("Coverage status", "Unknown");
  await summaries.first().click();
  await main.getByText("No public release for this season.").first().scrollIntoViewIfNeeded();
  assert.equal(await table.locator("a").count(), 0);
  await page.waitForTimeout(900);
}
