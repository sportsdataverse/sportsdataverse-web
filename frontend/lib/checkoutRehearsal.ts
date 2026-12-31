import { scaleLimits } from "./planCatalog.ts";
import { TIERS } from "./tiers.ts";

// Isolated state for the operator preview. There is no billing client, session
// storage or API request. This module never supplies a real entitlement.
export type SandboxPlan = "plus" | "pro" | "scale" | "team";

export function sandboxPlan(plan: SandboxPlan) {
  if (plan === "scale") return { name: "Scale", ...scaleLimits };
  if (plan !== "plus" && plan !== "pro" && plan !== "team") throw new Error("Unknown sandbox plan");
  const { label, priceUsd, monthlyCalls, perMinute, maxRows } = TIERS[plan];
  if (maxRows === null) throw new Error("Sandbox plan needs a row limit");
  return { name: label, priceUsd, monthlyCalls, perMinute, maxRows };
}

export function sandboxQuote(plan: SandboxPlan) {
  return {
    plan, livemode: false, currency: "usd", unit_amount: sandboxPlan(plan).priceUsd * 100,
    recurring: { interval: "month", interval_count: 1 }, tax_behavior: "exclusive",
  };
}

export const checkoutLabels = {
  submit: "Start test checkout",
  cancel: "Cancel test checkout",
  return: "Return from checkout",
  paid: "Deliver payment event",
  failed: "Simulate failed payment",
  portal: "Return from test portal",
  refresh: "Refresh test membership",
  refund: "Simulate refund",
};

export type CheckoutEvent = keyof typeof checkoutLabels;
const phases = {
  ready: ["submit"],
  checkout: ["return", "cancel", "failed"],
  cancelled: ["submit"],
  pending: ["paid", "failed"],
  active: ["paid", "portal", "refund"],
  failed: ["submit"],
  checking: ["refresh", "refund"],
  refunded: ["submit"],
} satisfies Record<string, CheckoutEvent[]>;

type Phase = keyof typeof phases;
export type CheckoutState = {
  plan: SandboxPlan;
  phase: Phase;
  sessions: number;
  membershipChanges: number;
  duplicateEvents: number;
  entitled: boolean;
  providerActive: boolean;
  priceVerified: boolean;
  taxNotice: string;
  message: string;
  allowed: CheckoutEvent[];
};

export function startCheckout(plan: SandboxPlan, quote = sandboxQuote(plan)): CheckoutState {
  const { name, priceUsd } = sandboxPlan(plan);
  const priceVerified = quote?.plan === plan && quote.livemode === false &&
    quote.currency === "usd" && quote.unit_amount === priceUsd * 100 &&
    quote.recurring?.interval === "month" && quote.recurring.interval_count === 1 &&
    quote.tax_behavior === "exclusive";
  return {
    plan, sessions: 0, membershipChanges: 0, duplicateEvents: 0, entitled: false, providerActive: false, priceVerified,
    phase: priceVerified ? "ready" : "failed",
    taxNotice: name + " costs $" + priceUsd + " USD per month plus applicable tax. Tax is added at checkout.",
    message: priceVerified
      ? "Test mode. No card or charge is involved."
      : "This test price does not match the selected plan. Check the sandbox catalog before retrying.",
    allowed: priceVerified ? [...phases.ready] : [],
  };
}

export function updateCheckout(state: CheckoutState, event: CheckoutEvent): CheckoutState {
  if (!state.priceVerified || !state.allowed.includes(event)) return state;
  function enter(phase: Phase, message: string): CheckoutState {
    return { ...state, phase, allowed: [...phases[phase]], message, entitled: phase === "active" };
  }
  switch (event) {
    case "submit":
      return { ...enter("checkout", "Test checkout opened. Return to see the confirmation delay."),
        sessions: state.sessions + 1 };
    case "cancel":
      return enter("cancelled", "Test checkout cancelled. Your selected plan is ready to retry.");
    case "return":
      return enter("pending", "Waiting for the test payment event. Access stays locked until it arrives.");
    case "paid":
      if (state.phase === "active") {
        return { ...state, duplicateEvents: state.duplicateEvents + 1,
          message: "Duplicate payment ignored. Test membership is unchanged." };
      }
      return { ...enter("active", "Test membership confirmed. Replay the event to check for duplicates."),
        providerActive: true, membershipChanges: state.membershipChanges + 1 };
    case "failed":
      return enter("failed", "The test payment failed. Access remains locked. Retry with the same plan.");
    case "portal":
      return enter("checking", "Checking the current test membership after the portal visit. Access is paused.");
    case "refresh":
      return state.providerActive
        ? enter("active", "The test portal confirmed the membership is still active.")
        : enter("refunded", "The test portal reports no active membership. Access stays locked.");
    case "refund":
      return { ...enter("refunded", "Refund confirmed. Existing test sessions have lost access."),
        providerActive: false, membershipChanges: state.membershipChanges + 1 };
  }
}

// Match a simulated webhook to its original checkout. A late delivery must
// never confirm a later retry or revoke a different test membership.
export function replayPayment(state: CheckoutState, receipt: Pick<CheckoutState, "sessions" | "plan">,
  event: "paid" | "failed" | "refund") {
  return state.sessions === receipt.sessions && state.plan === receipt.plan
    ? updateCheckout(state, event) : state;
}

// Re-evaluate a previously opened test session against the current membership.
// A later subscription to the same plan cannot reactivate a refunded session.
export function testSessionAllowed(previous: CheckoutState, current: CheckoutState) {
  return previous.entitled && current.entitled && current.providerActive &&
    previous.sessions === current.sessions && previous.plan === current.plan;
}

export function checkoutReceipt(state: CheckoutState) {
  return {
    mode: "synthetic", launch: "held", signedInPurchaseVerified: false,
    plan: state.plan, priceVerified: state.priceVerified, result: state.phase,
    sessions: state.sessions, membershipChanges: state.membershipChanges,
    duplicateEvents: state.duplicateEvents, simulatedAccess: state.entitled,
  };
}
