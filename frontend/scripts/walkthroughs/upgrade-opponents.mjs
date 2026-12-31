import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/opponents",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  await main.getByText("Compare all omissions",{exact:true}).click();
  await main.getByRole("link",{name:/^Omit CLE /}).click();
  await main.getByRole("heading",{name:"Without CLE"}).waitFor();
  await main.getByRole("link",{name:"See omitted CLE games"}).click();
  await main.getByRole("heading",{name:"Against Cleveland Cavaliers"}).waitFor();
  const href = await main.getByRole("link",{name:"Download sensitivity CSV"}).getAttribute("href");
  assert.equal(new URL(href,base).searchParams.get("detail"),"sensitivity");
  await button("Compare teams").click();
}
