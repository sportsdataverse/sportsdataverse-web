import assert from "node:assert/strict";

export default async function rosters(page, base) {
  await page.goto(base + "/data/rosters", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const link = name => main.getByRole("link", { name, exact: true });
  assert.match(await main.locator("#compare").innerText(), /8 of 19 names shared/);
  await main.getByRole("searchbox", { name: "Team name" }).fill("Indiana");
  await main.getByRole("button", { name: "Find teams" }).press("Enter");
  await link("Both years · Indiana Pacers").click();
  await page.waitForURL(url => url.searchParams.get("b") === "Indiana Pacers");
  await main.getByText("A · Indiana Pacers · 2025", { exact: true }).waitFor();
  await link("College · Charleston and James Madison").click();
  await page.waitForURL(url => url.searchParams.get("league") === "MBB", { waitUntil: "networkidle" });
  await link("Both · 1").click();
  const names = main.locator("#names");
  await names.getByText("AJ Smith", { exact: true }).waitFor();
  assert.equal(await names.locator("li").count(), 1);
  assert.match(await names.innerText(), /Teams listing this name · 2025 \(2\)/);
  assert.notEqual(await link("Record A · AJ Smith").getAttribute("href"), await link("Record B · AJ Smith").getAttribute("href"));
  const filters = new URL(await link("Download filtered CSV").getAttribute("href"), base).searchParams;
  assert.equal(filters.get("sample"), "Both");
  assert.equal(filters.get("league"), "MBB");
}
