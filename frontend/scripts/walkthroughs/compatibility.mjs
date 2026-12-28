// Needs an authenticated Developer and SDV_SPORTS_LABS.
export default async function compatibility(page, base) {
  await page.goto(base + "/workspace/history/compatibility");
  await page.getByRole("button", { name: "Run report" }).click();
  await page.locator("section table").first().waitFor();
  await page.locator("figure svg").first().scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Reset example" }).click();
  await page.locator("section table").first().waitFor({ state: "detached" });
}
