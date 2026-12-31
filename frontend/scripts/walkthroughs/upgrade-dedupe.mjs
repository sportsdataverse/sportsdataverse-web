import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/dedupe", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  await button("Try practice scores").press("Enter");
  await main.getByRole("combobox", { name: "Second field" }).selectOption("1");
  await button("Find repeats").click();
  await main.getByText("Check what keeping these rows would lose").click();
  assert(await button("Save impact CSV").isDisabled());
  await button("Keep row 1").click();
  await main.getByLabel("Field impact").selectOption("Recoverable blanks");
  await button("Next group").click();
  await button("Inspect gap group 1").click();
  await main.getByText("Keeping row 1 · Your choice").waitFor();
  assert(await button("Save impact CSV").isEnabled());
  await button("Keep row 3").click();
  await main.getByText("No fields match this impact.").waitFor();
}
