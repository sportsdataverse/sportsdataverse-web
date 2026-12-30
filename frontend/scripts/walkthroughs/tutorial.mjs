import assert from "node:assert/strict";

export default async function tutorial(page, base) {
  await page.goto(base + "/data/tutorial", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Tutorial steps" });
  await steps.getByText("Examples").click();
  for (const language of ["curl", "R", "Python", "JavaScript"]) {
    if (language !== "curl") await page.locator("summary").filter({ hasText: new RegExp("^" + language + "$") }).click();
    const code = page.getByLabel(language + " example", { exact: true });
    assert.match(await code.inputValue(), /SDV_API_KEY/);
    assert.ok(await page.getByRole("button", { name: "Copy " + language, exact: true }).isVisible());
  }
  await steps.getByText("Results").click();
  const table = page.getByRole("table", { name: "Archived games and outcomes" });
  assert.equal(await table.getByRole("row").count(), 4);
  await table.getByRole("cell", { name: "-7", exact: true }).waitFor();
  const csv = page.locator('a[download="sdv-mbb-2025-sample.csv"]');
  assert.match(decodeURIComponent(await csv.getAttribute("href")), /Hampton Pirates.*mbb_schedule_2025.csv/);
  await page.getByLabel("Games in preview").selectOption("2");
  await page.getByRole("button", { name: "Run archived example" }).click();
  const preview = page.getByRole("table", { name: "Archived project preview" });
  assert.equal(await preview.getByRole("row").count(), 3);
  await steps.getByText("Practice").click();
  const sandbox = page.getByRole("region", { name: "Synthetic API sandbox" });
  const button = name => sandbox.getByRole("button", { name, exact: true });
  const offset = sandbox.getByLabel("offset", { exact: true });
  await sandbox.getByText(/Games 1–3 of 6/).waitFor();
  await sandbox.getByRole("button", { name: /^Search and sort/ }).click();
  await sandbox.getByRole("region", { name: "Query results" }).waitFor();
  await sandbox.getByRole("button", { name: /^Show original rows/ }).click();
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
