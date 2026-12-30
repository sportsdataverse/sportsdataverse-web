import assert from "node:assert/strict";

export default async function tools(page, base) {
  await page.goto(base + "/data/tools", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Learn SQL" }).press("Enter");
  await main.getByRole("searchbox").fill("group csv");
  await main.getByRole("combobox", { name: "Source" }).selectOption("Local files");
  await main.getByRole("button", { name: "Add Summarize a CSV" }).click();
  await main.getByRole("button", { name: "Up · Summarize a CSV" }).click();
  const link = main.getByRole("link", { name: "Link to this toolkit" });
  const url = "/data/tools?kit=releases,fields,recipes,summarize,sql#toolkit";
  assert.equal(await link.getAttribute("href"), url);
  await main.getByRole("button", { name: "Clear list" }).click();
  await main.getByRole("button", { name: "Undo" }).click();
  await main.getByRole("checkbox", { name: "Complete Field dictionary" }).check();
  await main.getByText("1 of 5 complete", { exact: true }).waitFor();
  await main.getByRole("checkbox", { name: "Only unfinished steps" }).check();
  assert.equal(await main.locator("#toolkit ol li").count(), 4);
  assert.equal(await link.getAttribute("href"), url);
  await link.click();
  await page.waitForURL(base + url);
  await main.getByRole("heading", { name: "Your toolkit (5)" }).waitFor();
  await main.getByText("0 of 5 complete", { exact: true }).waitFor();
  assert.equal(await main.locator("#toolkit ol a").nth(3).getAttribute("href"), "/data/summarize");
}
