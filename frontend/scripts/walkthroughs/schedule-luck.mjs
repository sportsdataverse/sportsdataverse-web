// Local authenticated walkthrough with league import enabled.
export default async function luck(page, base) {
  await page.goto(base + "/workspace");
  await page.getByText("Fantasy league import", { exact: true }).click();
  const data = {
    version: 1,
    id: "mock",
    sport: "nfl",
    teams: ["A", "B", "C", "D"].map((id) => ({ id, name: id })),
    scoring: [{ stat: "receptions", points: 0 }],
    roster: [],
  };
  await page
    .getByLabel("League JSON")
    .setInputFiles({
      name: "league.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await page.getByLabel(/I have permission/).check();
  await page
    .getByText("Schedule luck and expected wins", { exact: true })
    .click();
  await page.getByLabel("Matchup JSON").fill(
    JSON.stringify([
      { week: 1, state: "final", a: "A", b: "B", scoreA: 10, scoreB: 9 },
      { week: 1, state: "final", a: "C", b: "D", scoreA: 10, scoreB: 8 },
    ]),
  );
  await page.getByRole("button", { name: "Calculate expected wins" }).click();
  await page.getByText("0.8333", { exact: true }).first().waitFor();
  await page.getByLabel("Weekly results").selectOption("1");
  await page.getByText("Weekly win expectation", { exact: true }).waitFor();
}
