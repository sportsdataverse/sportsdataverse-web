import assert from "node:assert/strict";
import test from "node:test";
import { examples, tutorialSample as rows } from "../lib/publicTutorial.ts";
import { TERMS_VERSION } from "../lib/billing.ts";
import {
  admitted, advance, checkpoint, invitation, nextStep, onboardingReceipt, resume,
} from "../lib/onboardingTest.ts";

const step = (session: ReturnType<typeof admitted>, action: Parameters<typeof advance>[1]) =>
  advance(session, action, TERMS_VERSION, rows);

test("only the invited pilot account can continue to an approved destination", () => {
  assert.deepEqual(invitation("approved", "/data/tutorial"), { accepted: true, destination: "/data/tutorial" });
  for (const target of ["//example.org", "https://example.org", "/account?next=outside", "/account/../admin"]) {
    assert.equal(invitation("approved", target).destination, "/account");
  }
  for (const scenario of ["expired", "mismatch", "audience"] as const) {
    assert.equal(invitation(scenario, "/account").accepted, false);
  }
  assert.match(invitation("expired", "/account").message!, /replacement/);
});

test("restore the first incomplete step and record a verified historical fixture separately from live access", () => {
  const start = admitted("scale", "/data/tutorial");
  assert.equal(step(start, "submit"), start);
  assert.equal(nextStep(start), "Review plan");
  const agreed = step(start, "consent");
  assert.equal(agreed.agreement, TERMS_VERSION);
  const pending = step(step(agreed, "submit"), "return");
  assert.equal(step(pending, "verify"), pending);
  assert.equal(nextStep(resume(checkpoint(pending), TERMS_VERSION, rows)), "Test checkout");
  const paid = step(pending, "paid");
  assert.equal(nextStep(resume(checkpoint(paid), TERMS_VERSION, rows)), "First historical request");
  assert.equal(advance(paid, "verify", TERMS_VERSION, []), paid);
  const changed = [rows[0], rows[1], { ...rows[2], away_score: 0 }];
  assert.equal(advance(paid, "verify", TERMS_VERSION, changed), paid);
  const complete = step(paid, "verify");
  assert.equal(nextStep(complete), "Complete");
  assert.deepEqual(resume(checkpoint(complete), TERMS_VERSION, rows), complete);
  const receipt = onboardingReceipt(complete);
  assert.equal(receipt.agreement, TERMS_VERSION);
  assert.equal(receipt.historicalSampleVerified, true);
  assert.equal(receipt.signedInPurchaseVerified, false);
  assert.equal(receipt.launch, "held");
  assert.equal(receipt.returnPath, "/data/tutorial");
  assert.match(examples.curl, /SDV_API_KEY/);
  assert.doesNotMatch(checkpoint(complete) + JSON.stringify(receipt), /Bearer|API_KEY|pilot-1|Hampton/);
  const refunded = step(complete, "refund");
  assert.equal(refunded.verified, false);
  assert.equal(nextStep(resume(checkpoint(refunded), TERMS_VERSION, rows)), "Test checkout");
});

test("incompatible revisions, unexpected destinations and impossible payment sequences cannot resume", () => {
  const saved = checkpoint(step(admitted("pro", "/account"), "consent"));
  assert.equal(resume(saved, "changed", rows), null);
  for (const bad of ["bad json", null, "x".repeat(4097), saved.replace("/account", "//other"),
    saved.replace("pro", "unknown"), saved.replace("consent", "paid"),
    saved.replace('"consent"', '"consent","submit","verify"')]) {
    assert.equal(resume(bad, TERMS_VERSION, rows), null);
  }
});
