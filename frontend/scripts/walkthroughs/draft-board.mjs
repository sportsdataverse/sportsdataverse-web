export default async function draft(page, base) {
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
  await page
    .getByLabel("League JSON")
    .setInputFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await page.getByLabel(/I have permission/).check();
  await page.getByText("Draft board", { exact: true }).click();
  const press = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const name of [
    "Start board",
    "Keeper",
    "Pick",
    "Undo last entry",
    "Save draft",
  ])
    await press(name);
  await page.getByText(/Draft saved in this tab/).waitFor();
  await press("Pick");
  await press("Open saved draft");
  await page.getByText("Saved draft opened.").waitFor();
  await page.getByText("Ranked targets · top 4 of 4").waitFor();
}
