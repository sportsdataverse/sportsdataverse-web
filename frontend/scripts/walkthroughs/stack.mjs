import assert from "node:assert/strict";

export default async function stack(page, base) {
  await page.goto(base + "/data/stack", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice files").press("Enter");
  await main.getByText(/The headers differ/).waitFor();
  await select("Header policy", "Union");
  await select("Repeated rows", "Require unique");
  await button("Review stack").click();
  await main.getByText(/Repeated records found/).waitFor();
  assert.equal(await button("Save stacked CSV").count(), 0);
  await main.getByRole("checkbox", { name: "Show repeated rows only" }).check();
  await main.getByText("Rows 1–2 of 2").waitFor();
  await select("Repeated rows", "Keep first");
  await button("Review stack").click();
  await main.getByText("4 planned rows · 2 omitted").waitFor();
  await select("Preview field", "4");
  assert.doesNotMatch(await main.innerText(), /Morgan/);
  await main.getByRole("checkbox", { name: /Show input values/ }).check();
  await main.getByText(/Morgan/).waitFor();
  await button("Save stacked CSV").waitFor();
  await select("Header policy", "Shared");
  assert.equal(await button("Save stacked CSV").count(), 0);
  await button("Review stack").click();
  await main.getByText("3 planned rows · 3 omitted").waitFor();
  await button("Clear files").click();
  assert.equal(await button("Review stack").count(), 0);
}
