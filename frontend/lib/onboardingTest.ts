import {
  checkoutLabels, checkoutReceipt, sandboxPlan, startCheckout, updateCheckout,
  type CheckoutEvent, type SandboxPlan,
} from "./checkoutRehearsal.ts";

export const destinations = ["/account", "/data/tutorial"] as const;
export const plans: SandboxPlan[] = ["plus", "pro", "scale", "team"];
export const scenarios = {
  approved: "Approved pilot",
  expired: "Expired invitation",
  mismatch: "Different account",
  audience: "Outside pilot group",
};
export type Scenario = keyof typeof scenarios;

function safeDestination(target: string) {
  return destinations.find(path => path === target) ?? "/account";
}

// A fixed point in test time keeps the expired case reproducible.
const pilot = { audience: "pilot", account: "pilot-1", expiresAt: 120 };
const identities = {
  approved: { account: "pilot-1", audience: "pilot", minute: 10 },
  expired: { account: "pilot-1", audience: "pilot", minute: 120 },
  mismatch: { account: "pilot-2", audience: "pilot", minute: 10 },
  audience: { account: "pilot-1", audience: "general", minute: 10 },
};

export function invitation(scenario: Scenario, target: string) {
  const identity = identities[scenario];
  if (identity?.audience !== pilot.audience) {
    return { accepted: false, message: "This account is outside the approved pilot group." } as const;
  }
  if (identity.minute >= pilot.expiresAt) {
    return { accepted: false, message: "Invitation expired. Ask the pilot organizer for a replacement." } as const;
  }
  if (identity.account !== pilot.account) {
    return { accepted: false, message: "Account mismatch. Sign in with the invited test account." } as const;
  }
  return { accepted: true, destination: safeDestination(target) } as const;
}

export type Game = {
  home_display_name: string;
  away_display_name: string;
  home_score: number;
  away_score: number;
  game_date: string;
};

// Independent home-minus-away checks against the pinned tutorial release.
const margins = [32, -7, -11];

type Action = CheckoutEvent | "consent" | "verify";
export function admitted(plan: SandboxPlan, destination: string) {
  return {
    checkout: startCheckout(plan), destination: safeDestination(destination),
    agreement: "", verified: false, events: [] as Action[],
  };
}
export type Session = ReturnType<typeof admitted>;

// Replay only actions that were possible at that exact point in the journey.
// Changing the agreement revision invalidates saved consent and payment events.
export function advance(session: Session, event: Action, revision: string, rows: Game[]): Session {
  const { checkout, agreement, events } = session;
  if (!agreement) {
    if (event !== "consent" || !revision) return session;
    return { ...session, agreement: revision, events: [event] };
  }
  if (agreement !== revision || event === "consent") return session;
  if (event === "verify") {
    if (!checkout.entitled || session.verified || rows.length !== margins.length ||
      rows.length > sandboxPlan(checkout.plan).maxRows ||
      rows.some((row, i) => row.home_score - row.away_score !== margins[i])) return session;
    return { ...session, verified: true, events: [...events, event] };
  }
  const next = updateCheckout(checkout, event);
  if (next === checkout) return session;
  return { ...session, checkout: next, verified: session.verified && next.entitled, events: [...events, event] };
}

export function checkpoint({ checkout, agreement, destination, events }: Session) {
  return JSON.stringify({ plan: checkout.plan, agreement, destination, events });
}

export function resume(raw: string | null, revision: string, rows: Game[]): Session | null {
  if (!raw || raw.length > 4096) return null;
  try {
    const { plan, agreement, destination, events } = JSON.parse(raw);
    if (!plans.includes(plan) || !destinations.includes(destination) || !Array.isArray(events) ||
      events.length > 256 || agreement !== (events.length ? revision : "")) return null;
    let session = admitted(plan, destination);
    for (const event of events) {
      if (typeof event !== "string" || !(event === "consent" || event === "verify" ||
        Object.hasOwn(checkoutLabels, event))) return null;
      const next = advance(session, event as Action, revision, rows);
      if (next === session) return null;
      session = next;
    }
    return session;
  } catch {
    return null;
  }
}

export function nextStep(session: Session | null) {
  if (!session) return "Test sign-in";
  if (!session.agreement) return "Review plan";
  if (!session.checkout.entitled) return "Test checkout";
  return session.verified ? "Complete" : "First historical request";
}

export function onboardingReceipt(session: Session) {
  return {
    ...checkoutReceipt(session.checkout), simulatedSignIn: "approved pilot",
    returnPath: session.destination, agreement: session.agreement || null,
    historicalSampleVerified: session.verified, next: nextStep(session),
  };
}
