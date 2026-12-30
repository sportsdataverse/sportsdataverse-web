import assert from "node:assert/strict";

export default async function opponents(page, base) {
  await page.goto(base + "/data/opponents", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await choose("Games", "Away");
  await choose("Minimum each", "2");
  await main.getByRole("button", { name: "Compare teams" }).press("Enter");
  await main.getByText(/^9 shared opponents/).waitFor();
  await main.getByText("Plot average margin gaps").click();
  assert.equal(await main.locator("#opponents svg path").count(), 9);
  await main.getByRole("link", { name: "CLE", exact: true }).click();
  await page.waitForURL(url => url.searchParams.get("pick") === "CLE");
  assert.match(await main.locator("#evidence").innerText(), /Against Cleveland Cavaliers/);
  const csv = await main.getByRole("link", { name: "Download game evidence CSV" }).getAttribute("href");
  assert.equal(new URL(csv, base).searchParams.get("detail"), "games");
  await main.getByRole("link", { name: "Swap teams" }).click();
  await main.getByRole("heading", { name: /^NY vs. BOS/ }).waitFor();
  await main.getByText(/^Head-to-head/).click();
  assert.equal(await main.locator("#results details").first().locator("li").count(), 10);
}
