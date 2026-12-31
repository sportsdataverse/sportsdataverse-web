import assert from "node:assert/strict";
export default async function run(page,base) {
  await page.goto(base+"/data/standings",{waitUntil:"networkidle"});
  const main=page.locator("main");
  await main.getByLabel("Target position").selectOption("15");
  await main.getByRole("button",{name:"Show standings"}).press("Enter");
  const line = main.locator("#line");
  await line.getByText("Top 15 cutoff").waitFor();
  await line.getByText("Compare qualifying teams").click();
  assert.equal(await line.locator("li").count(),30);
  assert.match(await line.getByText("Download cutoff scenarios CSV").getAttribute("href"),/goal=15&detail=line/);
  await main.getByText("Opening day",{exact:true}).click();
  await main.getByText(/Fewer than 15 teams qualify/).waitFor();
  assert.equal(await line.getByText("Download cutoff scenarios CSV").count(),0);
}
