import assert from "node:assert/strict";

export default async function fields(page, base) {
  await page.goto(base + "/data/fields", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const picker = name => main.getByRole("combobox", { name, exact: true });
  const link = main.getByRole("link", { name: "Link to this view" });
  const search = main.getByRole("searchbox", { name: "Search names and definitions" });
  await search.fill("neutral sites");
  await main.getByText("1 field across 3 releases").waitFor();
  assert.equal(await link.count(), 0);
  await search.clear();
  await picker("Exact field").selectOption("full_name");
  await picker("Dataset").selectOption("mbb-rosters");
  await picker("Compare dataset with").selectOption("nba-rosters");
  await picker("Season").selectOption("2025");
  await main.getByText(/Different leagues can reuse/).waitFor();
  await main.locator("summary").filter({ hasText: "Type, role and coverage" }).press("Enter");
  await picker("Coverage").selectOption("Partial");
  await link.click();
  await page.waitForURL(url => url.searchParams.get("status") === "Partial", { waitUntil: "networkidle" });
  assert.equal(await picker("Coverage").inputValue(), "Partial");
  await main.getByText(/15,221 of 15,223 populated · 2 missing/).waitFor();
  const coverage = main.getByRole("link", { name: "Check coverage" });
  assert.equal(await coverage.getAttribute("href"), "/data/availability?dataset=mbb-rosters&season=2025&field=full_name");
  await coverage.scrollIntoViewIfNeeded();
}
