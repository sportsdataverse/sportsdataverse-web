import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/reconcile",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  await button("Try practice files").press("Enter");
  await main.getByText("1 of 2 pairs edited · 50.00%").waitFor();
  await main.getByLabel("Edit type").selectOption("Replaced");
  await main.getByText(/Before row 1 → After row 2/).waitFor();
  const reveal = main.getByLabel(/Show old and new/);
  await reveal.check();
  await main.getByText('"89"',{exact:true}).waitFor();
  await main.getByLabel("Audit field").selectOption("0");
  await main.getByText("No edits match this selection.").waitFor();
  assert.equal(await reveal.isChecked(),false);
  assert.ok(await button("Save field edits CSV").isDisabled());
}
