export default async function check(page, base) {
  await page.goto(base + "/workspace");
  await page.getByText("Fantasy league import", { exact: true }).click();
  const data = {
    version: 1,
    id: "mock",
    sport: "nfl",
    teams: ["A", "B"].map((id) => ({ id, name: id })),
    scoring: [{ stat: "td", points: 6 }],
    roster: [
      { team: "A", slot: "wr", player: "p1" },
      { team: "B", slot: "wr", player: "p2" },
    ],
  };
  await page.getByLabel("League JSON").setInputFiles({
    name: "league.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  const title = page.getByText("Best ball roster simulations", { exact: true });
  if (await title.count()) throw Error("Consent missing");
  await page.getByLabel(/I have permission/).check();
  await title.click();
  const input = page.getByLabel("Best ball JSON");
  const example = JSON.parse(await input.inputValue());
  example.players[0].weeks[1] = null;
  await input.fill(JSON.stringify(example));
  const button = page.getByRole("button", { name: "Simulate best ball" });
  await button.click();
  await page.getByText("Season outcomes · seed 42", { exact: true }).waitFor();
  await page.getByLabel("Best ball week").selectOption("2");
  await page.getByText("Vacant", { exact: true }).waitFor();
  await input.fill("{}");
  await button.click();
  await page.getByRole("alert").first().waitFor();
  if (await page.getByText("First simulation", { exact: true }).count())
    throw Error("Stale output");
  await page.getByLabel(/I have permission/).uncheck();
  if (await title.count()) throw Error("Consent withdrawn");
}
