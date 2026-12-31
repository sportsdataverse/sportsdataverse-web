import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/scoreboard",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  const link = name => main.getByRole("link",{name});
  await main.getByText("1 of 10 · 10.0%",{exact:true}).waitFor();
  await link("Compare days of the same size").click();
  await main.getByText(/Only dates with 10 matching games/).waitFor();
  await link(/^Nearest scoring average/).click();
  await page.waitForURL(u=>u.searchParams.get("date")!=="2025-03-14" && u.searchParams.get("peer")==="size");
  const url = await link("Download daily comparisons CSV").getAttribute("href");
  assert.equal(new URL(url,base).searchParams.get("detail"),"context");
  await button("Show scores").click();
  await link("Compare all game days").waitFor();
}
