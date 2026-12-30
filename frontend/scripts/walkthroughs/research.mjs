import assert from "node:assert/strict";

export default async function research(page,base) {
  await page.goto(base+"/data/research",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  await main.getByLabel("Study").selectOption("roster");
  await main.getByRole("combobox",{name:"Team",exact:true}).selectOption("IND");
  await button("Start checklist").click();
  await page.waitForURL(url=>url.searchParams.get("team")==="IND",{waitUntil:"networkidle"});
  const first = main.getByRole("checkbox",{name:/Complete Check the definition/});
  await first.press("Space");
  await main.getByLabel("Remaining only").check();
  assert.equal(await first.count(),0);
  const notes = main.getByLabel("Findings and limitations");
  await notes.fill("Review name overlap.");
  const link = await main.getByText("Public checklist link").getAttribute("href");
  assert.equal(link,"/data/research?topic=roster&team=IND&season=2025");
  await button("Clear progress").click();
  assert.equal(await notes.inputValue(),"");
  await button("Undo").click();
  assert.ok(await first.isChecked());
  assert.equal(await notes.inputValue(),"Review name overlap.");
  await main.getByLabel(/Open saved progress/).setInputFiles({
    name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("{}"),
  });
  await main.getByRole("alert").waitFor();
  assert.equal(await notes.inputValue(),"Review name overlap.");
}
