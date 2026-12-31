import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/filter",{waitUntil:"networkidle"});
  const main=page.locator("main");
  const click=name=>main.getByRole("button",{name,exact:true}).click();
  const select=(name,v)=>main.getByRole("combobox",{name,exact:true}).selectOption(v);
  await click("Try practice scores");
  await select("Field 1","2");
  await select("Match 1","At least");
  await main.getByLabel("Value 1",{exact:true}).fill("95");
  await click("Add condition");
  await main.getByLabel("Value 2",{exact:true}).fill("North");
  await click("Apply filter");
  await main.getByText("Compare a different match threshold").click();
  await select("Minimum matches","1");
  await main.getByText(/5 would be kept · 3 added/).waitFor();
  await select("Review rows","Added");
  assert.equal(await main.getByRole("button",{name:/Keep row/}).count(),3);
  await select("Condition to ignore","1");
  await main.getByText(/3 would be kept · 1 added/).waitFor();
}
