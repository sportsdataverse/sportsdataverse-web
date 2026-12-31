import assert from "node:assert/strict";

export default async function dedupe(page, base) {
  await page.goto(base + "/data/dedupe", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice scores").press("Enter");
  await select("Second field", "1");
  await button("Find repeats").click();
  await main.getByText(/5 retained · 2 removed/).waitFor();
  await main.getByText("Keeping row 3 · Suggested").waitFor();
  assert(await button("Save retained CSV").isDisabled());
  await main.getByRole("checkbox", { name: /Show values/ }).check();
  await main.getByText(/94/).first().waitFor();
  await button("Keep row 1").click();
  assert(await button("Save retained CSV").isEnabled());
  await button("Next group").click();
  await main.getByText(/Identical records/).waitFor();
  await main.getByRole("checkbox", { name: /Only groups/ }).check();
  await main.getByText("Keeping row 1 · Your choice").waitFor();
  await button("Use suggestion").click();
  assert(await button("Save decisions CSV").isDisabled());
  await button("Keep row 3").click();
  await select("Suggested record", "Last");
  assert.equal(await button("Save decisions CSV").count(), 0);
  await button("Clear data").click();
  assert.equal(await button("Find repeats").count(), 0);
}
