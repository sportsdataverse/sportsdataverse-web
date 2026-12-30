import assert from "node:assert/strict";

export default async function reconcile(page, base) {
  await page.goto(base + "/data/reconcile", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice files" }).press("Enter");
  await main.getByText("1 added · 1 removed · 1 changed · 1 unchanged").waitFor();
  await main.getByText(/Ambiguous rows · 3 · Missing keys · 1/).waitFor();
  await main.getByText(/Shared fields · 2/).click();
  await main.getByText(/points · 1 of 2 pairs changed/).waitFor();
  const filter = main.getByRole("combobox", { name: "Result filter" });
  await filter.selectOption("Changed");
  await main.getByText("Results 1–1 of 1").waitFor();
  assert.doesNotMatch(await main.innerText(), /001/);
  const reveal = main.getByRole("checkbox", { name: /Include keys/ });
  await reveal.check();
  await main.getByText(/"001"/).waitFor();
  await main.getByRole("combobox", { name: "Before key" }).selectOption({ label: "team" });
  assert.equal(await reveal.isChecked(), false);
  assert.equal(await filter.inputValue(), "All");
  await main.getByRole("button", { name: "Clear files" }).click();
  assert.equal(await main.getByRole("heading", { name: "Trace changes" }).count(), 0);
}
