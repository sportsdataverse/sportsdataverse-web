export default async function extraction(page, base) {
  await page.goto(base + "/data/budget", { waitUntil: "networkidle" });
  await page.getByText("Compare extraction methods", { exact: true }).click();
  await page.getByLabel("Modeled plan").selectOption({ label: "Free" });
  const compare = page.getByRole("button", { name: "Compare transfers" });
  await compare.press("Enter");
  await page.getByText("Paged export excluded for Free.").waitFor();
  await page.getByText(/36 projected bytes/).waitFor();
  await page.getByLabel("Modeled plan").selectOption({ label: "Developer" });
  await compare.click();
  if (!await page.getByText(/Paged export excluded for Developer/).count())
    await page.getByText(/First switch at 1001 rows to Paged export/).waitFor();
  await page.getByLabel("Maximum rows", { exact: true }).fill("");
  await compare.click();
  await page.getByRole("alert").filter({ hasText: "Maximum rows" }).waitFor();
}
