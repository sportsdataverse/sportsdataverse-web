// Local walkthrough using a fixture account. Intercept writes to prevent real changes.
export default async function environment(page, base) {
  await page.route("**/api/account/keys", (route) => {
    const req = route.request(),
      data = req.postDataJSON();
    if (
      req.method() !== "PATCH" ||
      data.key_id !== "sdv_example" ||
      data.environment !== "testing"
    )
      return route.abort();
    return route.fulfill({ json: { ok: true, environment: data.environment } });
  });
  await page.goto(base + "/account");
  await page.getByLabel("Environment for sdv_example").selectOption("testing");
  await page.getByRole("button", { name: "Save environment" }).click();
  await page.getByText("Environment · testing", { exact: true }).waitFor();
}
