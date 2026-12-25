// Local, opt-in login with a temporary browser profile. Never persist cookies or
// use a PR-controlled hostname for real sign-in. CI runs only the guest check.
import { checkMember, memberQuery } from "./lib/check-member.mjs";
import assert from "node:assert/strict";
import { launchOptions, loadChromium } from "./lib/browser.mjs";

const baseURL = "https://www.sportsdataverse.org";
const member = process.argv.includes("--member");
if (member && process.env.CI) throw new Error("Interactive member check is local only");

async function checkProvider() {
  const providers = await fetch(baseURL + "/api/auth/providers", { redirect: "error", signal: AbortSignal.timeout(15000) });
  assert.equal(providers.status, 200);
  assert.equal((await providers.json()).github?.id, "github");
}

async function checkGuest() {
  const guest = await fetch(baseURL + memberQuery, { redirect: "error", signal: AbortSignal.timeout(15000) });
  assert.equal(guest.status, 401);
}

// Collect both results even if the provider endpoint is unavailable.
const checks = await Promise.allSettled([checkProvider(), checkGuest()]);
for (const [index, check] of checks.entries()) {
  const name = index === 0 ? "GitHub provider" : "Guest denial";
  if (check.status === "fulfilled") console.log(name, "passed.");
  else {
    console.error(name, "failed.", check.reason.message);
    process.exitCode = 1;
  }
}

if (member && !process.exitCode) {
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
