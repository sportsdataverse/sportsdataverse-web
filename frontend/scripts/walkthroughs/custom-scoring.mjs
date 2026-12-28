// Local authenticated walkthrough with league import enabled.
export default async function scoring(page, base) {
  await page.goto(base + "/workspace");
  await page.getByText("Fantasy league import", { exact: true }).click();
  const data = {
    version: 1,
    id: "mock",
    sport: "nfl",
    teams: [{ id: "A", name: "Shore" }],
    scoring: [{ stat: "receptions", points: 0 }],
    roster: [{ team: "A", player: "p1", slot: "WR1" }],
  };
  await page.getByLabel("League JSON").setInputFiles({
    name: "league.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByLabel(/I have permission/).check();
  await page.getByText("Custom scoring projections", { exact: true }).click();
  await page.getByLabel("Projected lines").fill(
    JSON.stringify([
      {
        player: "p1",
        position: "WR",
        stats: [{ stat: "receptions", value: 6 }],
      },
    ]),
  );
  await page
    .getByRole("button", { name: "1 per reception", exact: true })
    .click();
  await page.getByRole("button", { name: "Compare projections" }).click();
  await page.getByLabel("Contribution breakdown").waitFor();
  await page.getByRole("figure").getByText("6", { exact: true }).waitFor();
}
