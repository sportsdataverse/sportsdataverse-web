import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkoutReceipt, replayPayment, sandboxPlan, sandboxQuote, startCheckout, testSessionAllowed, updateCheckout,
  type CheckoutEvent, type SandboxPlan,
} from "../lib/checkoutRehearsal.ts";

function steps(plan: SandboxPlan, ...events: CheckoutEvent[]) {
  return events.reduce(updateCheckout, startCheckout(plan));
}

test("sandbox checks the selected plan, test price and exclusive monthly terms before submission", () => {
  for (const [key, expected] of [["plus", 500], ["pro", 1500], ["scale", 3000], ["team", 5000]] as const) {
    const quote = sandboxQuote(key);
    assert.equal(quote.unit_amount, expected);
    const ready = startCheckout(key);
    assert.deepEqual(ready.allowed, ["submit"]);
    assert.match(ready.taxNotice, /USD per month plus applicable tax/);
    for (const bad of [
      { livemode: true }, { currency: "cad" }, { unit_amount: expected + 1 },
      { recurring: { interval: "year", interval_count: 1 } },
      { recurring: { interval: "month", interval_count: 3 } },
      { tax_behavior: "inclusive" }, { plan: key === "team" ? "scale" as const : "team" as const },
    ]) {
      const blocked = startCheckout(key, { ...quote, ...bad });
      assert.equal(blocked.priceVerified, false);
      assert.deepEqual(blocked.allowed, []);
      assert.equal(updateCheckout(blocked, "submit"), blocked);
    }
  }
  assert.deepEqual(sandboxPlan("scale"), {
    name: "Scale", priceUsd: 30, monthlyCalls: 300000, perMinute: 450, maxRows: 15000,
  });
  assert.throws(() => sandboxPlan("commercial" as SandboxPlan));
});

test("cancelling, retrying and double clicking preserve the selection and isolate each checkout", () => {
  const first = steps("scale", "submit", "submit");
  assert.equal(first.sessions, 1);
  const cancelled = updateCheckout(first, "cancel");
  assert.equal(cancelled.phase, "cancelled");
  assert.equal(cancelled.plan, "scale");
  assert.equal(cancelled.entitled, false);
  const pending = updateCheckout(updateCheckout(cancelled, "submit"), "return");
  assert.equal(pending.sessions, 2);
  assert.equal(pending.entitled, false);
  assert.equal(replayPayment(pending, first, "paid"), pending);
  assert.equal(replayPayment(pending, { ...pending, plan: "pro" }, "paid"), pending);
  const paid = replayPayment(pending, pending, "paid");
  const replay = replayPayment(paid, pending, "paid");
  assert.equal(replay.membershipChanges, 1);
  assert.equal(replay.duplicateEvents, 1);
  assert.equal(replay.entitled, true);
});

test("the return page and failed payment never grant access", () => {
  const pending = steps("pro", "submit", "return");
  assert.equal(pending.phase, "pending");
  assert.equal(pending.entitled, false);
  const failed = updateCheckout(pending, "failed");
  assert.match(failed.message, /failed/);
  assert.equal(failed.entitled, false);
  assert.equal(updateCheckout(failed, "paid"), failed);
  assert.equal(failed.membershipChanges, 0);
  assert.equal(updateCheckout(failed, "submit").sessions, 2);
  assert.equal(steps("pro", "refresh", "paid").entitled, false);
});

test("portal recheck pauses access and a refund takes precedence over stale events", () => {
  const active = steps("team", "submit", "return", "paid");
  const checking = updateCheckout(active, "portal");
  assert.equal(checking.entitled, false);
  const refreshed = updateCheckout(checking, "refresh");
  assert.equal(refreshed.entitled, true);
  assert.equal(refreshed.membershipChanges, 1);
  assert.equal(testSessionAllowed(active, refreshed), true);
  assert.equal(testSessionAllowed(active, checking), false);
  assert.equal(updateCheckout({ ...checking, providerActive: false }, "refresh").entitled, false);
  for (const initial of [checking, refreshed]) {
    const refunded = replayPayment(initial, active, "refund");
    assert.equal(refunded.entitled, false);
    assert.equal(testSessionAllowed(active, refunded), false);
    const retry = updateCheckout(updateCheckout(refunded, "submit"), "return");
    const renewed = updateCheckout(retry, "paid");
    assert.equal(renewed.entitled, true);
    assert.equal(testSessionAllowed(active, renewed), false);
    assert.equal(replayPayment(renewed, active, "refund"), renewed);
    assert.equal(updateCheckout(refunded, "refresh"), refunded);
    assert.equal(replayPayment(refunded, active, "paid"), refunded);
    assert.equal(replayPayment(refunded, active, "refund"), refunded);
    assert.deepEqual(checkoutReceipt(refunded), {
      mode: "synthetic", launch: "held", signedInPurchaseVerified: false,
      plan: "team", priceVerified: true, result: "refunded", sessions: 1,
      membershipChanges: 2, duplicateEvents: 0, simulatedAccess: false,
    });
  }
});
