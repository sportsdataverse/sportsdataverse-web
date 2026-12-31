export default async function run(page, base) {
  await page.goto(base + "/data/workload", { waitUntil: "networkidle" });
  await page.getByText("Replay daily usage", { exact: true }).click();
  await page.getByRole("button", { name: "Normalize usage" }).press("Enter");
  const area = page.getByRole("region", { name: "Next cycle forecast" });
  await area.getByLabel("Daily scale").fill("0");
  await area.getByLabel("One-time import calls").fill("150");
  await area.getByText("Proposed · 150 calls").waitFor();
  await area.getByText(/Earliest feasible import/).waitFor();
  await area.getByLabel("Daily ceiling").fill("149");
  await area.getByText(/No import day fits/).waitFor();
  await area.getByLabel("Monthly allowance").fill("");
  await area.getByRole("alert").waitFor();
}
