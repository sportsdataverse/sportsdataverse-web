import assert from "node:assert/strict";

export default async function merge(page, base) {
  await page.goto(base + "/data/merge", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice files" }).press("Enter");
  const build = main.getByRole("button", { name: "Build preview" });
  await main.getByText(/The right keys must be unique/).waitFor();
  assert.equal(await build.isDisabled(), true);
  await main.getByRole("checkbox", { name: /Match a second field/ }).check();
  await main.getByRole("combobox", { name: "Join type" }).selectOption("Full");
  await main.getByRole("checkbox", { name: "code", exact: true }).uncheck();
  await main.getByText(/9 rows × 7 columns/).waitFor();
  await build.click();
  await main.getByText(/Rows 1–9 of 9/).waitFor();
  await main.getByRole("combobox", { name: "Output field" }).selectOption({ label: "R3_coach" });
  assert.doesNotMatch(await main.innerText(), /Kai/);
  await main.getByRole("checkbox", { name: /Show input values/ }).check();
  await main.getByText(/"Kai"/).waitFor();
  const save = main.getByRole("button", { name: "Save merged CSV" });
  await save.waitFor();
  await main.getByRole("checkbox", { name: "code", exact: true }).check();
  assert.equal(await save.count(), 0);
  await main.getByRole("button", { name: "Clear files" }).click();
}
