import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/gaps", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  await main.getByLabel("Group column").selectOption("1");
  await main.getByLabel("Date budget").selectOption("1");
  await main.getByLabel("Recovery order").selectOption("Newest first");
  await main.getByText(/1 of 2 dates planned · 1 gap recovered · 5 of 6 slots/).waitFor();
  const region = main.getByRole("region", { name: "Recovery plan" });
  assert.match(await region.innerText(), /2024-02-29/);
  await main.getByLabel("Date coverage").selectOption("All groups missing");
  await main.getByText("No missing dates match.").waitFor();
  assert.equal(await main.getByText("Save recovery plan (CSV)").count(), 0);
}
