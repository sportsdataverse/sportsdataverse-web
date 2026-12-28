// Local authenticated walkthrough with league import enabled.
export default async function check(page, base) {
  await page.goto(base + "/workspace");
  await page.getByText("Fantasy league import", { exact: true }).click();
  const league = {
    version: 1,
    id: "fixture",
    sport: "nfl",
    teams: ["A", "B"].map((id) => ({ id, name: id })),
    scoring: [{ stat: "pass_td", points: 4 }],
    roster: [
      { team: "A", slot: "QB1", player: "p1" },
      { team: "B", slot: "QB1", player: "p2" },
    ],
  };
  await page
    .getByLabel("League JSON")
    .setInputFiles({
      name: "league.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(league)),
    });
  await page.getByLabel(/I have permission/).check();
  await page.getByText("Dynasty player valuation", { exact: true }).click();
  await page
    .getByRole("button", { name: "Calculate dynasty values", exact: true })
    .click();
  await page.getByText("Dynasty values", { exact: true }).waitFor();
  await page.getByLabel("Annual breakdown").selectOption("1");
  await page
    .getByText("Discounted annual contribution", { exact: true })
    .waitFor();
  await page.getByLabel("Dynasty JSON").fill("{}");
  await page
    .getByRole("button", { name: "Calculate dynasty values", exact: true })
    .click();
  await page.getByRole("alert").first().waitFor();
}
