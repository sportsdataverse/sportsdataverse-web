import assert from "node:assert/strict";

export default async function run(page, base) {
  await page.goto(base + "/data/practice", { waitUntil: "networkidle" });
  await page.getByText("Simulate API responses", { exact: true }).click();
  const area = page.getByRole("region", { name: "Compare retry policies" });
  const report = async () => {
    const href = await area.getByRole("link", { name: "Save recovery transcript (JSON)" }).getAttribute("href");
    return JSON.parse(decodeURIComponent(href.split(",")[1])).fixed;
  };
  await area.getByLabel("Maximum attempts").fill("2");
  assert.equal((await report()).attempts, 2);
  await area.getByLabel("Maximum attempts").fill("5");
  assert.ok((await report()).duplicates > 0);
  await area.getByLabel("Operation").selectOption("POST");
  assert.equal((await report()).reason, "Write blocked from replay");
  await area.getByLabel("Cancel at").fill("0");
  assert.equal((await report()).attempts, 0);
}
