import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/series",{waitUntil:"networkidle"});
  const region = page.getByRole("region",{name:"Series leads"});
  await region.getByText(/After 19 meetings · By wins BOS · By total points BOS/).waitFor();
  await region.getByText("Inspect postgame leads").click();
  assert.equal(await region.locator("li").count(),19);
  const href = await region.getByRole("link",{name:"Download series leads CSV"}).getAttribute("href");
  assert.match(href,/detail=leads/);
  await region.getByRole("link",{name:/Meeting 19$/}).scrollIntoViewIfNeeded();
}
