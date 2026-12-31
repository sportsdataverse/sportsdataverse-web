import assert from "node:assert/strict";

export default async function run(page, base) {
  await page.goto(base + "/data/tutorial", { waitUntil: "networkidle" });
  const area = page.getByRole("region", { name: /Compare your response/ });
  await area.getByText("Load archived JSON").press("Enter");
  const check = area.getByText("Check response", { exact: true });
  await check.click();
  await area.getByText(/Order and scores match/).waitFor();
  const input = area.getByLabel("Response JSON or data array");
  const { data } = JSON.parse(await input.inputValue());
  data[0].home_score = 0;
  await input.fill(JSON.stringify([data[0], data[0]]));
  await check.click();
  await area.getByText(/differs on home_score/).waitFor();
  await area.getByText(/repeats row 1/).waitFor();
  await area.getByText("Clear response").click();
  assert.equal(await input.inputValue(), "");
}
