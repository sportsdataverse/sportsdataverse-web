import assert from "node:assert/strict";

export default async function tutorial(page, base) {
  await page.goto(base + "/data/tutorial", { waitUntil: "networkidle" });
  const sandbox = page.getByRole("region", { name: "Synthetic API sandbox" });
  const button = name => sandbox.getByRole("button", { name, exact: true });
  const offset = sandbox.getByLabel("offset", { exact: true });
  await sandbox.getByText(/Games 1–3 of 6/).waitFor();
  await button("Next page").press("Enter");
  await sandbox.getByText(/Games 4–6 of 6/).waitFor();
  assert.equal(await offset.inputValue(), "3");
  await button("Previous page").click();
  await offset.fill("");
  assert.equal(await button("Next page").count(), 0);
  assert.equal(await button("Save synthetic JSON").count(), 0);
  await button("Simulate").click();
  await sandbox.getByText(/400 ·/).waitFor();
  await button("Empty season").click();
  await sandbox.getByText(/No games in this season/).waitFor();
  await button("Last page").click();
  await sandbox.getByText(/Games 5–6 of 6/).waitFor();
  assert.ok(await button("Next page").isDisabled());
  await button("Simulate 429").click();
  await sandbox.getByText(/429 ·/).waitFor();
  await button("Retry now").click();
  await sandbox.getByText(/Games 5–6 of 6/).waitFor();
  assert.match(await sandbox.locator("code").innerText(), /limit=4&offset=4$/);
  await sandbox.getByText("Response JSON").click();
  const reply = JSON.parse(await sandbox.locator("pre").innerText());
  assert.deepEqual(reply.data.map(row => row.game_id), [596, 595]);
  await button("Reset").click();
  await sandbox.getByText(/Games 1–3 of 6/).waitFor();
}
