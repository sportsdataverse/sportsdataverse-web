// Local, opt-in login with a temporary browser profile. Never persist cookies or
// use a PR-controlled hostname for real sign-in. CI runs only the guest check.
import { checkMember, memberQuery } from "./lib/check-member.mjs";
import assert from "node:assert/strict";
import { launchOptions, loadChromium } from "./lib/browser.mjs";

const baseURL = "https://www.sportsdataverse.org";
const member = process.argv.includes("--member");
if (member && process.env.CI) throw new Error("Interactive member check is local only");

const providers = await fetch(baseURL + "/api/auth/providers", { redirect: "error", signal: AbortSignal.timeout(15000) });
assert.equal(providers.status, 200);
assert.equal((await providers.json()).github?.id, "github");
const guest = await fetch(baseURL + memberQuery, { redirect: "error", signal: AbortSignal.timeout(15000) });
assert.equal(guest.status, 401);
console.log("GitHub provider and guest denial passed.");

if (member) {
  const browser = await (await loadChromium()).launch({ ...launchOptions(), headless: false });
  try {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await page.goto("/platform/query", { waitUntil: "domcontentloaded" });
    console.log("Complete your normal GitHub member sign-in in this window within three minutes.");
    await page.getByRole("button", { name: "Open command menu" }).waitFor({ timeout: 180000 });
    assert.equal(new URL(page.url()).origin, baseURL);
    await checkMember(context.request);
    console.log("Organization membership and a one-row live warehouse query passed.");
  } finally {
    await browser.close();
  }
}
