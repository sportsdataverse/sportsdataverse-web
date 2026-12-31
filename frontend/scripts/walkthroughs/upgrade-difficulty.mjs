import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/difficulty",{waitUntil:"networkidle"});
  const region = page.getByRole("region",{name:"Weight comparison"});
  await region.getByText('Rank 15 → 24 · Places gained -9', {exact:true}).waitFor();
  await region.getByText("Explain the difference by opponent").click();
  assert.equal(await region.locator("details").first().locator("li").count(),29);
  const href=await region.getByRole("link",{name:"Download opponent effects CSV"}).getAttribute("href");
  assert.match(href,/detail=effects/);
  await region.getByRole("link",{name:"Switch to Per opponent"}).click();
  await region.getByRole("link",{name:"Switch to Per game"}).waitFor();
}
