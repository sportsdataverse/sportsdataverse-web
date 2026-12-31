import assert from "node:assert/strict";

export default async function workload(page, base) {
  await page.goto(base + "/data/workload", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const compare = () => main.getByRole("button", { name: "Compare starts" }).press("Enter");
  await compare();
  await main.getByRole("heading", { name: "1,916 of 2,000 monthly calls" }).waitFor();
  await main.getByText("46 minutes above 30 calls/min").waitFor();
  await main.getByText("0 minutes above 30 calls/min").waitFor();
  await main.getByText("Daily peaks and balances").click();
  await main.getByText("2027-03-06", { exact: true }).waitFor();
  await main.getByLabel("Monthly calls", { exact: true }).fill("68");
  assert.equal(await main.locator("a[download]").count(), 0);
  await compare();
  await main.getByText(/first exceeded on 2027-03-02/).waitFor();
  await main.getByRole("group", { name: "Job A" }).getByLabel("Active days").selectOption("Off");
  await compare();
  await main.getByRole("heading", { name: "1,088 of 68 monthly calls" }).waitFor();
  const url = await main.getByText("Download jobs (CSV)").getAttribute("href");
  assert.match(decodeURIComponent(url), /"Job C","Weekends","8","09:00","09:01"/);
  await main.getByRole("button", { name: "Reset example" }).click();
  await compare();
  await main.getByText("84 calls left.", { exact: false }).waitFor();
}
