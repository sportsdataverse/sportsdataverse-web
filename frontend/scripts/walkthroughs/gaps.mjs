import assert from "node:assert/strict";

export default async function gaps(page, base) {
  await page.goto(base + "/data/gaps", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  await main.getByText(/3 of 3 expected dates/).waitFor();
  await main.getByLabel("Group column").selectOption("1");
  await main.getByText(/4 of 6 expected dates/).waitFor();
  await main.getByLabel("Show group").selectOption("1");
  await main.getByText(/2 of 3 expected dates/).waitFor();
  assert.match(await main.innerText(), /2024-02-29/);
  await main.getByRole("button", { name: "Review excluded rows" }).click();
  await main.getByText("Row 6 · Invalid date").waitFor();
  await main.getByRole("combobox", { name: "Schedule", exact: true }).selectOption("Weekly");
  await main.getByText(/1 of 2 expected dates/).waitFor();
  await main.getByLabel("End", { exact: true }).fill("2024-02-27");
  await main.getByText(/chronological order/).waitFor();
  await main.getByRole("button", { name: "Use observed dates" }).click();
  await main.getByText(/1 of 2 expected dates/).waitFor();
}
