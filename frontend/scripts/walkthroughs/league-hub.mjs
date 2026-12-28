export default async function hub(page, base) {
  await page.goto(base + "/workspace");
  await page.getByText("Fantasy league import", { exact: true }).click();
  await page.getByText("Connected leagues", { exact: true }).click();
  const press = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const [id, points] of [
    ["red", 4],
    ["blue", 6],
  ]) {
    const data = {
      version: 1,
      id,
      sport: "nfl",
      teams: [{ id: "A", name: "Harbor" }],
      scoring: [{ stat: "td", points }],
      roster: [{ team: "A", slot: "QB", player: "p1" }],
    };
    await page.getByLabel("League JSON").setInputFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await page.getByLabel(/I have permission/).check();
    await page.getByLabel("League projections JSON").fill(
      JSON.stringify({
        label: id,
        pending: ["p1"],
        lines: [
          { player: "p1", position: "QB", stats: [{ stat: "td", value: 2 }] },
        ],
      }),
    );
    await press("Connect or refresh " + id);
    await page.getByText("Use nfl/" + id, { exact: true }).waitFor();
  }
  await press("Open all connections");
  await page.getByText("2 leagues loaded.").waitFor();
  const hub = page
    .locator("details")
    .filter({ has: page.getByText("Connected leagues", { exact: true }) })
    .last();
  for (const n of ["8", "12"])
    await hub.getByText(n, { exact: true }).first().waitFor();
  await press("Use nfl/red");
  await page.getByText("Preview · NFL · red").waitFor();
  await press("Disconnect nfl/red");
  await press("Open all connections");
  await page.getByText("1 leagues loaded.").waitFor();
  if (await hub.getByText("Use nfl/red", { exact: true }).count())
    throw Error("Disconnected league restored");
  await press("Use nfl/blue");
  await page.getByText("Preview · NFL · blue").waitFor();
  await page.getByLabel(/I have permission/).check();
  const restored = JSON.parse(
    await page.getByLabel("League projections JSON").inputValue(),
  );
  if (restored.lines[0].stats[0].value !== 2 || restored.pending[0] !== "p1")
    throw Error("Lost scoring inputs");
}
