import assert from "node:assert/strict";

export default async function rest(page, base) {
  await page.goto(base + "/data/rest", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  const submit = main.getByRole("button", { name: "Show report" });
  const download = main.getByRole("link", { name: "Download filtered CSV" });
  await choose("Days off", "Back-to-back");
  await submit.press("Enter");
  await main.getByText(/^13 of 93 completed games/).waitFor();
  const href = await download.getAttribute("href");
  await main.getByRole("link", { name: "Next", exact: true }).click();
  await page.waitForURL(url => url.searchParams.get("page") === "2", { waitUntil: "networkidle" });
  assert.equal(await download.getAttribute("href"), href);
  assert.equal(await main.locator("#games li").count(), 3);
  await choose("Days off", "");
  await choose("Team", "Oklahoma City Thunder");
  await choose("Opponent", "Indiana Pacers");
  await choose("Designation", "Home");
  await choose("Compared with opponent", "More rest");
  await submit.click();
  await main.getByText(/^1 of 106 completed games/).waitFor();
  await main.getByText(/Team 7 · Opponent 4 · Difference \+3/).scrollIntoViewIfNeeded();
  assert.match(await main.locator("#games").innerText(), /2025-06-05/);
  const query = new URL(await download.getAttribute("href"), base).searchParams;
  assert.equal(query.get("opponent"), "Indiana Pacers");
  assert.equal(query.has("page"), false);
}
