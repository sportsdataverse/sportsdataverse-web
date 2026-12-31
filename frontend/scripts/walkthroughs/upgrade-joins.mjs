import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/joins",{waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByRole("button",{name:"Try practice files"}).click();
  await main.getByText("Estimate savings from consolidating repeats").click();
  await main.getByText("7 projected rows · 2 fewer").waitFor();
  await main.getByLabel("Row budget").fill("5");
  await main.getByText(/Still over budget even/).waitFor();
  await main.getByLabel("Consolidate repeats on").selectOption("Both");
  await main.getByText("5 projected rows · 4 fewer").waitFor();
  await main.getByText(/row budget alone · 2/).waitFor();
  await main.getByRole("checkbox",{name:/Match a second/}).check();
  await main.getByText("6 projected rows · 1 fewer").waitFor();
  assert.equal(await main.getByText("Save consolidation CSV").count(),1);
}
