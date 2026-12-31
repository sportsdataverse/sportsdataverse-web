import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/research",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  const checks = main.getByRole("checkbox",{name:/^Complete /});
  const note = main.getByLabel("Findings and limitations");
  await checks.first().check();
  await note.fill("Confirm sample.");
  const [file] = await Promise.all([page.waitForEvent("download"),button("Save progress").click()]);
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  await button("Clear progress").click();
  await checks.nth(1).check();
  await note.fill("Confirm units.");
  await main.getByLabel(/Open saved progress/).setInputFiles({
    name:"study.json",mimeType:"application/json",buffer:Buffer.concat(chunks),
  });
  await main.getByText("Lost if replaced (1)").waitFor();
  await button("Combine progress").click();
  assert.equal(await note.inputValue(),"Confirm units.\n\nConfirm sample.");
  await main.getByText("Preview brief",{exact:true}).click();
  await main.getByRole("region",{name:"Brief text"}).waitFor();
  await button("Undo").click();
  assert.equal(await note.inputValue(),"Confirm units.");
}
