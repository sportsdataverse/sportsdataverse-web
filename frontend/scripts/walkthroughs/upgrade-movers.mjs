import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/movers",{waitUntil:"networkidle"});
  const region = page.getByRole("region",{name:"Change across measures"});
  await region.getByText("Inspect all measures").click();
  assert.equal(await region.locator("ul li").count(),8);
  await region.getByRole("link",{name:"Turnovers per game"}).click();
  await page.getByRole("heading",{name:"Turnovers per game · 2024 to 2025"}).waitFor();
  await region.getByText("Teams by number of improvements").click();
  assert.equal(await region.locator("ol li").count(),30);
  const href=await region.getByRole("link",{name:"Download all measures CSV"}).getAttribute("href");
  assert.match(href,/metric=avgTurnovers.*detail=breadth/);
}
