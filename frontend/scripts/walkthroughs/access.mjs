import assert from "node:assert/strict";

// Public evidence records only the signed-out gate. No administrator data in clips.
export default async function access(page, base) {
  const url = base + "/platform/admin/access";
  await page.goto(url, { waitUntil: "networkidle" });
  const signIn = page.getByRole("button", { name: "Sign in with GitHub" });
  await signIn.focus();
  assert.equal(await signIn.evaluate(el => document.activeElement === el), true);
  await page.goto(url + "?plan=team&role=admin&left=Scale&right=Live&route=%2Fworkspace%2Flive#personas", { waitUntil: "networkidle" });
  await signIn.waitFor();
  assert.equal(await page.getByRole("combobox").count(), 0);
  assert.doesNotMatch(await page.content(), /Reset preview|Swap visitors|Compare plan access|Visitor benefits|Compare modeled visitors|Copy scenario link/);
}
