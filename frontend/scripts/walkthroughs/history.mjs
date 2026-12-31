import assert from "node:assert/strict";

export default async function history(page, base) {
  await page.goto(base + "/data/history", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  const click = name => main.getByRole("link", { name, exact: true }).click();
  await choose("Team", "MIA");
  await choose("Games", "Away");
  await choose("Minimum games", "10");
  await choose("Checkpoints", "Month ends");
  await main.getByLabel("Through date").fill("2025-03-14");
  await main.getByRole("button", { name: "Show history" }).press("Enter");
  await main.getByRole("heading", { name: "MIA · 2025-03-14 · Rank 18" }).waitFor();
  await main.getByText("Shared rank with DAL").waitFor();
  assert.equal(await main.locator("#results svg path").count(), 4);
  await click("Biggest fall · -3");
  await main.getByRole("heading", { name: "MIA · 2025-02-28 · Rank 19" }).waitFor();
  await click("Previous checkpoint");
  await main.getByRole("heading", { name: "MIA · 2025-01-31 · Rank 16" }).waitFor();
  const link = await main.getByRole("link", { name: "Download selected standings CSV" }).getAttribute("href");
  assert.equal(new URL(link, base).searchParams.get("through"), "2025-01-31");
  await click("Latest");
  await main.getByText("Shared rank with DAL").waitFor();
}
