import assert from "node:assert/strict";

// Public evidence records only the signed-out gate. No administrator data in clips.
export default async function visibility(page, base) {
  const url = base + "/platform/admin/visibility";
  await page.goto(url, { waitUntil: "networkidle" });
  const signIn = page.getByRole("button", { name: "Sign in with GitHub" });
  await signIn.focus();
  assert.equal(await signIn.evaluate(el => document.activeElement === el), true);
  await page.goto(url + "?plan=team&role=admin", { waitUntil: "networkidle" });
  await signIn.waitFor();
  assert.equal(await page.getByRole("combobox").count(), 0);
  assert.doesNotMatch(await page.content(), /Reset preview|Swap visitors|Compare plan access|Visitor benefits/);
}
