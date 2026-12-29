// Run against both viewport sizes, using only the archived digest and a synthetic file.
export default async function quality(page, base) {
  await page.goto(base + "/data/catalog?dataset=nba-rosters&season=2025", { waitUntil: "networkidle" });
  const quality = page.getByRole("link", { name: "Release quality and corrections" });
  if (await quality.getAttribute("href") !== "/data/quality?dataset=nba-rosters&season=2025") {
    throw new Error("Catalog did not link to the exact release");
  }
  await quality.click();
  const verifier = page.getByRole("region", { name: "Verify a download" });
  const season = verifier.getByRole("combobox", { name: "Season" });
  const receipt = verifier.getByRole("button", { name: "Download receipt" });
  const checksum = verifier.getByRole("textbox", { name: "SHA-256 checksum" });
  const paste = verifier.getByRole("radio", { name: "Paste checksum" });
  const compare = verifier.getByRole("button", { name: "Check checksum" });
  await verifier.getByText("rosters_2025.csv").waitFor();
  const expected = await verifier.locator("code").first().innerText();
  await paste.check();
  await checksum.fill(expected);
  await compare.click();
  await verifier.getByText("Checksum matches the selected release.").scrollIntoViewIfNeeded();
  await receipt.waitFor();
  await page.waitForTimeout(800);
  await checksum.fill("invalid");
  await compare.click();
  await verifier.getByText(/Enter all 64/).waitFor();
  if (await receipt.count()) throw new Error("Invalid input retained a receipt");
  await season.selectOption("2026");
  await paste.check();
  await checksum.fill(expected);
  await compare.click();
  await verifier.getByText("Checksum does not match the selected release.").waitFor();
  const recovery = verifier.getByRole("link", { name: /NBA · Player rosters · 2025/ });
  await recovery.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await recovery.click();
  await verifier.getByText("rosters_2025.csv").waitFor();
  await page.waitForLoadState("networkidle");
  if (await receipt.count()) throw new Error("Release change retained a receipt");
  await verifier.getByLabel("Local CSV").setInputFiles({
    name: "sample.csv", mimeType: "text/csv", buffer: Buffer.from("id\n1\n"),
  });
  await verifier.getByRole("button", { name: "Check file" }).click();
  await verifier.getByText("File does not match the selected release.").scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await paste.check();
  if (await receipt.count()) throw new Error("Method change retained a receipt");
}
