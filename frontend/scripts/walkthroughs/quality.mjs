import assert from "node:assert/strict";

// Run against both viewport sizes, using only the archived digest and a synthetic file.
export default async function quality(page, base) {
  await page.goto(base + "/data/quality", { waitUntil: "networkidle" });
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return performance.getEntriesByType("resource").map(entry => new URL(entry.name).pathname);
  });
  assert.ok(!fonts.some(path => /BarlowCondensed[-_]600/i.test(path)), "Quality fetched the extra semibold font");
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
  const table = page.locator("#nba-rosters");
  assert.ok(await table.locator("table tbody tr").count() > 0);
  assert.equal(await table.locator(".sdv-report").count(), 0);
  const sidecar = verifier.getByRole("link", { name: "Download .sha256" });
  assert.equal(await sidecar.getAttribute("download"), "rosters_2025.csv.sha256");
  const line = decodeURIComponent((await sidecar.getAttribute("href")).split(",")[1]);
  assert.equal(line, expected + "  rosters_2025.csv\n");
  await verifier.getByRole("radio", { name: "Checksum file" }).press("Space");
  const local = verifier.getByLabel("Local .sha256 file");
  const upload = body => local.setInputFiles({
    name: "check.sha256", mimeType: "text/plain", buffer: Buffer.from(body),
  });
  const compareFile = verifier.getByRole("button", { name: "Check checksum file" });
  await upload(line);
  await compareFile.press("Enter");
  await verifier.getByText(/Only the checksum was compared/).scrollIntoViewIfNeeded();
  await verifier.getByRole("button", { name: "Copy observed SHA-256" }).waitFor();
  await upload(line + line);
  await compareFile.click();
  await verifier.getByText(/Enter all 64/).waitFor();
  assert.equal(await receipt.count(), 0);
  await paste.check();
  await checksum.fill(line);
  await compare.click();
  await verifier.getByText("Checksum matches the selected release.").scrollIntoViewIfNeeded();
  await receipt.waitFor();
  await page.waitForTimeout(800);
  await checksum.fill(expected + " *other.csv");
  await compare.click();
  await verifier.getByText(/different filename/).waitFor();
  const clear = verifier.getByRole("button", { name: "Clear check" });
  await clear.click();
  assert.equal(await checksum.inputValue(), "");
  assert.equal(await receipt.count(), 0);
  await checksum.fill("invalid");
  await compare.click();
  await verifier.getByText(/Enter all 64/).waitFor();
  if (await receipt.count()) throw new Error("Invalid input retained a receipt");
  await season.selectOption("2026");
  await paste.check();
  await checksum.fill(expected);
  await compare.click();
  await verifier.getByText("Checksum does not match the selected release.").waitFor();
  assert.equal(await verifier.getByRole("link", { name: "Get the selected 2026 CSV" }).getAttribute("href"),
    await verifier.getByRole("link", { name: "Download 2026 CSV" }).getAttribute("href"));
  const recovery = verifier.getByRole("link", { name: /NBA · Player rosters · 2025/ });
  await recovery.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await recovery.click();
  await verifier.getByText("rosters_2025.csv").waitFor();
  await page.waitForLoadState("networkidle");
  if (await receipt.count()) throw new Error("Release change retained a receipt");
  const sample = { name: "sample.csv", mimeType: "text/csv", buffer: Buffer.from("id\n1\n") };
  await verifier.getByLabel("Local CSV").setInputFiles(sample);
  await verifier.getByRole("button", { name: "Check file" }).click();
  await verifier.getByText("File does not match the selected release.").scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await paste.check();
  if (await receipt.count()) throw new Error("Method change retained a receipt");
  await verifier.getByRole("radio", { name: "Choose file" }).check();
  await verifier.getByLabel("Local CSV").setInputFiles(sample);
  await clear.click();
  assert.equal(await verifier.getByLabel("Local CSV").inputValue(), "");
  assert.equal(await receipt.count(), 0);
  await table.getByRole("button", { name: "Search and sort" }).click();
  await table.locator(".sdv-report").waitFor();
  await table.getByRole("button", { name: "Show plain table" }).click();
  await table.locator("summary").click();
  await table.getByRole("link", { name: "Verify 2026" }).click();
  await verifier.getByText("rosters_2026.csv").waitFor();
  assert.equal(await season.inputValue(), "2026");
}
