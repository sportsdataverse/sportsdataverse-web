// Requires a metered Hobby session and research tools enabled.
export default async function teams(page, base) {
  await page.goto(base + "/workspace/team-identity");
  await page.getByLabel("Reference league").selectOption("West");
  await page.getByText("Percentiles against West").waitFor();
  await page.getByText("Season totals · Load an example or paste JSON").click();
  await page.getByRole("button", { name: "Basketball example" }).click();
  await page.getByText("Percentiles against North").waitFor();
}
