import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/stack",{waitUntil:"networkidle"});
  const main=page.locator("main");
  const select=(name,v)=>main.getByRole("combobox",{name,exact:true}).selectOption(v);
  const click=name=>main.getByRole("button",{name,exact:true}).click();
  await click("Try practice files");
  await select("Header policy","Union");
  await select("Repeated rows","Keep first");
  await click("Review stack");
  await main.getByText("Check field coverage after stacking").click();
  await main.getByText(/2 of 5 fields below 100%/).waitFor();
  await select("Required fill rate","50");
  await main.getByText(/1 of 5 fields below 50%/).waitFor();
  await click("Inspect field 4");
  assert.equal(await main.getByLabel("Preview field").inputValue(),"3");
  assert.doesNotMatch(await main.innerText(),/Dover/);
}
