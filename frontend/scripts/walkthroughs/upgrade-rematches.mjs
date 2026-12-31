import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/rematches",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  const choose = (name,value) => main.getByRole("combobox",{name,exact:true}).selectOption(value);
  await choose("Rematch outcome","Win");
  await choose("Minimum absolute margin change","10");
  await choose("Sort pairs","Largest movement");
  await button("Compare rematches").click();
  await main.getByRole("heading",{name:"Boston Celtics · 28 of 64 rematches"}).waitFor();
  assert.equal(await main.locator("#patterns li").count(),4);
  await main.getByRole("link",{name:"Inspect pairs · Both",exact:true}).click();
  await main.getByRole("heading",{name:"Boston Celtics · 16 of 64 rematches"}).waitFor();
  await main.getByText(/Median margin change \+28.5/).waitFor();
  const csv = await main.getByRole("link",{name:"Download pattern comparison CSV"}).getAttribute("href");
  assert.match(csv,/outcome=Win&pattern=All&movement=10&detail=patterns/);
  await main.getByRole("link",{name:"Include every pattern"}).click();
  await main.getByRole("heading",{name:"Boston Celtics · 28 of 64 rematches"}).waitFor();
}
