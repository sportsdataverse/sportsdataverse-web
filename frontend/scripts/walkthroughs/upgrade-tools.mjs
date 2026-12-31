import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/tools", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true }).click();
  await button("Learn SQL");
  await main.getByText("Named projects on this device").click();
  await main.getByLabel("Project name").fill("Study one");
  await button("Save as new");
  await main.getByText("Project saved.").waitFor();
  await main.getByRole("checkbox", { name: "Complete Field dictionary" }).check();
  await main.getByLabel("Project name").fill("Study two");
  await button("Save as new");
  await main.getByRole("combobox", { name: /Saved projects/ }).selectOption("Study one");
  await main.getByText("Compare saved projects").click();
  await main.getByLabel("Compare against").selectOption("Study two");
  await main.getByLabel("Step progress").selectOption("Ready to mark in selected");
  await main.getByLabel("Find compared tools").fill("FiELD");
  await main.getByText("1 of 4 steps shown").waitFor();
  const report = await main.getByText("Download comparison (CSV)").getAttribute("href");
  assert.doesNotMatch(decodeURIComponent(report), /Study one|Study two/);
  assert.equal(await main.getByText("Open shown steps without progress").getAttribute("href"), "/data/tools?kit=fields#toolkit");
  await button("Reset comparison");
  await main.getByText("4 of 4 steps shown").waitFor();
}
