import assert from "node:assert/strict";

export default async function releases(page, base) {
  await page.goto(base + "/data/releases", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const roster = main.getByRole("group", { name: "NBA · Player rosters" });
  const season = roster.getByRole("checkbox", { name: /2025/ });
  const college = main.getByRole("checkbox", { name: "MBB · Player rosters 2025" });
  assert.ok(await button("Download JSON").isDisabled());
  await season.press("Space");
  await college.check();
  await page.waitForURL(url => url.searchParams.get("files") === "nba-rosters.2025,mbb-rosters.2025");
  await page.reload({ waitUntil: "networkidle" });
  assert.ok(await season.isChecked());
  assert.ok(await college.isChecked());
  await main.getByText("2 files · 15,895 rows").scrollIntoViewIfNeeded();
  assert.ok(await button("Download inventory").isEnabled());
  await page.waitForTimeout(700);
  await roster.getByRole("button", { name: "Select all" }).click();
  assert.equal(await roster.getByRole("checkbox", { checked: true }).count(), 2);
  await roster.getByRole("button", { name: "Deselect all" }).click();
  assert.ok(await college.isChecked());
  assert.equal(await roster.getByRole("link", { name: /Verify.*2025/ }).getAttribute("href"),
    "/data/quality?dataset=nba-rosters&season=2025");
  await page.waitForTimeout(700);
  await button("Clear selection").click();
  assert.ok(await button("Copy plan link").isDisabled());
}
