export default async function auction(page, base) {
  await page.goto(base + "/workspace");
  await page.getByText("Fantasy league import", { exact: true }).click();
  const data = {
    version: 1,
    id: "demo",
    sport: "nfl",
    teams: ["A", "B"].map((id) => ({ id, name: id })),
    scoring: [{ stat: "td", points: 4 }],
    roster: [],
  };
  await page.getByLabel("League JSON").setInputFiles({
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByLabel(/I have permission/).check();
  await page.getByText("Draft board", { exact: true }).click();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const pool = page.getByLabel("Draft pool JSON");
  const parsed = JSON.parse(await pool.inputValue());
  parsed.slots[0].count = 4;
  parsed.players = Array.from({ length: 10 }, (_, i) => ({
    player: "p" + i,
    position: "QB",
    projection: 25 - i,
  }));
  await pool.fill(JSON.stringify(parsed));
  await page.getByLabel("Start an auction draft").check();
  await page.getByLabel(/Starting budget/).fill("30");
  await button("Start board").click();
  await page
    .getByText("A · $30 remaining · 4 open · Maximum bid $27")
    .waitFor();
  const price = page.getByLabel(/Keeper or pick price/);
  await price.fill("28");
  await page.getByText(/Insufficient funds/).waitFor();
  if (
    (await button("Pick").isEnabled()) ||
    (await button("Keeper").isEnabled())
  )
    throw Error("Invalid purchase enabled");
  await price.fill("8");
  await button("Keeper").click();
  await price.fill("20");
  await button("Pick").click();
  const balance = page.getByText("A · $2 remaining · 2 open · Maximum bid $1");
  await balance.waitFor();
  await button("Save draft").click();
  await page.getByText(/Draft saved in this tab/).waitFor();
  await button("Undo last entry").click();
  await page
    .getByText("A · $22 remaining · 3 open · Maximum bid $20")
    .waitFor();
  await button("Open saved draft").click();
  await balance.waitFor();
  await page.getByText(/Auction values · minimum/).scrollIntoViewIfNeeded();
}
