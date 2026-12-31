import assert from "node:assert/strict";

export default async function responseDeck(page, base) {
  await page.goto(base + "/data/practice", { waitUntil: "networkidle" });
  await page.getByText("Simulate API responses", { exact: true }).click();
  const deck = page.getByRole("list", { name: "Scripted responses" });
  assert.match(await deck.innerText(), /Connection lost. Keep page-2/);
  for (const [label, pattern] of [["Unknown season", /404/], ["No matches", /No records/],
    ["Truncated page", /Malformed/], ["Maintenance", /12:00:08/], ["Invalid season", /season=fall/]]) {
    await page.getByLabel("Response scenario").selectOption({ label });
    assert.match(await deck.innerText(), pattern);
  }
}
