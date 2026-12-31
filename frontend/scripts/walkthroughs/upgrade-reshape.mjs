import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/reshape",{waitUntil:"networkidle"});
  const main=page.locator("main");
  const click=name=>main.getByRole("button",{name,exact:true}).click();
  await click("Try practice scores");
  await main.getByLabel("Measure separator").selectOption("_");
  await main.getByText(/Cannot split these columns/).waitFor();
  await main.getByRole("combobox",{name:"team",exact:true}).selectOption("Keep");
  await main.getByText(/1 distinct measures · 3 distinct labels/).waitFor();
  await main.getByLabel(/Keep original names/).check();
  await main.getByText("9 output rows × 7 columns").waitFor();
  await click("Build preview");
  await main.getByText(/Rows 1–9 of 9/).waitFor();
  assert.doesNotMatch(await main.innerText(),/North/);
}
