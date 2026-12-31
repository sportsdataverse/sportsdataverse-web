import assert from "node:assert/strict";

export default async function releases(page, base) {
  await page.goto(base + "/data/releases", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const roster = main.getByRole("group", { name: "NBA · Player rosters" });
  const season = roster.getByRole("checkbox", { name: /2025/ });
  const college = main.getByRole("checkbox", { name: "MBB · Player rosters 2025" });
  // Budget three header elements per group and eight elements per file,
  // including the checkbox, CSV download and both release shortcuts.
  const groups = main.locator("fieldset");
  const count = await groups.getByRole("checkbox").count();
  const budget = 3 * (await groups.count()) + 8 * count;
  assert.ok((await groups.locator("*").count()) <= budget);
  assert.equal(await groups.getByRole("link", { name: /CSV · / }).count(), count);
  assert.equal(await groups.getByRole("link", { name: /^Catalog · / }).count(), count);
  assert.equal(await groups.getByRole("link", { name: /^Verify · / }).count(), count);
  assert.ok(await button("Download JSON").isDisabled());
  await season.press("Space");
  await college.check();
  await page.waitForURL(url => url.searchParams.get("files") === "nba-rosters.2025,mbb-rosters.2025");
  await page.reload({ waitUntil: "networkidle" });
  assert.ok(await season.isChecked());
  assert.ok(await college.isChecked());
  await main.getByText("2 files · 15,895 rows").scrollIntoViewIfNeeded();
  await main.getByText("2 datasets · 1 season", { exact: true }).waitFor();
  assert.ok(await button("Download inventory").isEnabled());
  await page.waitForTimeout(700);
  await roster.getByRole("button", { name: "Select all" }).click();
  assert.equal(await roster.getByRole("checkbox", { checked: true }).count(), 2);
  await roster.getByRole("button", { name: "Deselect all" }).click();
  assert.ok(await college.isChecked());
  assert.equal(await roster.getByRole("link", { name: /Verify.*2025/ }).getAttribute("href"),
    "/data/quality?dataset=nba-rosters&season=2025");
  await page.waitForTimeout(700);
  await button("Select archive").press("Enter");
  await main.getByText("4 datasets · 3 seasons", { exact: true }).waitFor();
  assert.ok(await button("Select archive").isDisabled());
  assert.equal(await groups.getByRole("checkbox", { checked: true }).count(), count);
  await button("Clear selection").click();
  assert.equal(await groups.getByRole("checkbox", { checked: true }).count(), 0);
  assert.equal(new URL(page.url()).searchParams.has("files"), false);
  assert.ok(await button("Copy plan link").isDisabled());
  await button("Add 2025").click();
  await main.getByText("4 datasets · 1 season", { exact: true }).waitFor();
  await button("Remove 2025").click();
  assert.equal(await groups.getByRole("checkbox", { checked: true }).count(), 0);
  await button("Undo change").click();
  assert.equal(await groups.getByRole("checkbox", { checked: true }).count(), 4);
  const editions = main.getByLabel("File and checksum check (UTC)");
  const first = await editions.locator("option").first().getAttribute("value");
  await editions.selectOption(first);
  await button("Show edition").click();
  await page.waitForURL(url => url.searchParams.get("edition") === first);
  assert.equal(await groups.getByRole("checkbox", { checked: true }).count(), 4);
  const receipt = await main.getByText("Save source receipt").getAttribute("href");
  const source = JSON.parse(decodeURIComponent(receipt.split(",")[1]));
  assert.equal(first, [source.slug, source.year, Date.parse(source.checked)].join("."));
  assert.equal(source.url, undefined);
  await main.getByText("Restore a saved plan").click();
  await main.getByLabel(/Plan file/).setInputFiles({
    name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{}"),
  });
  await main.getByRole("alert").waitFor();
  assert.equal(await groups.getByRole("checkbox", { checked: true }).count(), 4);
}
