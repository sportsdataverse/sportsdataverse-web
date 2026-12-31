export default async function changeAttribution(page, base) {
  await page.goto(base + "/data/reconcile", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Try practice files" }).press("Enter");
  await page.getByText("Attribute snapshot changes").click();
  await page.getByText(/1 absent, deletion unconfirmed/).waitFor();
  await page.getByLabel("Both extracts").check();
  await page.getByText(/1 inserted · 1 deleted · 1 revised/).waitFor();
  await page.getByLabel("Baseline date").fill("2026-04-01");
  await page.getByLabel("Replacement date").fill("2026-03-01");
  await page.getByText(/The baseline is newer/).waitFor();
  await page.getByLabel("Additional identity field").selectOption("points");
  await page.getByText(/0 rows in collisions/).waitFor();
}
