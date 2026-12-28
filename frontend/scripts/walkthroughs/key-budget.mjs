// Run against a fixture account. Intercept all key writes without changing real limits.
export default async function budget(page, base) {
  await page.route("**/api/account/keys", route => {
    const request = route.request();
    const { key_id, ceiling } = request.postDataJSON();
    if (request.method() !== "PUT" || key_id !== "sdv_example" || ![0, 50, null].includes(ceiling)) return route.abort();
    return route.fulfill({ json: { ok: true, budget: {
      ceiling, quota: 100, used: 4, remaining: ceiling === null ? 85 : Math.max(0, ceiling - 4), account_remaining: 85,
    } } });
  });
  await page.goto(base + "/account");
  for (const [cap, left] of [[50, 46], [0, 0]]) {
    await page.getByLabel("Monthly ceiling").fill(String(cap));
    await page.getByRole("button", { name: "Save ceiling" }).click();
    await page.getByText("Keys used 4 calls · " + left + " left for keys · 85 left on the account").waitFor();
  }
  await page.getByRole("button", { name: "Remove ceiling" }).click();
  await page.getByText("Monthly ceiling · None").waitFor();
}
