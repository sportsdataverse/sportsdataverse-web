import { catalog, scaleLimits, type DisplayPlan } from "./planCatalog.ts";
import { blocker, eligible, services, type Readiness, type Service } from "./planFit.ts";

export type AccessState = "Outside plan" | "Held" | "Ready";
export type Benefit = { title: string; state: AccessState; reason: string };

const kinds = Object.keys(services) as Service[];
const offers = catalog(null);
const developer = offers.find(plan => plan.name === "pro")!;
const staged: DisplayPlan = {
  ...developer, ...scaleLimits, name: "scale", label: "Scale",
  graphql: true, audience: "Staged historical plan",
};
export const modeledPlans = offers.flatMap(plan => plan.name === "team" ? [staged, plan] : [plan]);

// Keep the intended offer and the observed catalog separate. Never grant access from this report.
export function accessPreview(current: DisplayPlan[], ready: Readiness) {
  const accounts = modeledPlans.map(offer => {
    const active = current.find(plan => plan.name === offer.name);
    const benefits = kinds.map((service): Benefit => {
      const title = services[service];
      if (!eligible(offer, service)) return { title, state: "Outside plan", reason: "Excluded from this plan" };
      if (offer.name === "scale" && !active) return { title, state: "Held", reason: "Staged only" };
      if (!ready.catalog || !active?.verified) return { title, state: "Held", reason: "Catalog unverified" };
      const reason = blocker(active, service, ready);
      if (reason) return { title, state: "Held", reason: reason === "Outside plan" ? "Missing from current catalog" : reason };
      return { title, state: "Ready", reason: "Subject to account and dataset checks" };
    });
    const verified = !!active?.verified && ready.catalog;
    return { label: offer.label, benefits, limits: verified ? active : offer, verified };
  });
  const guests = ["Signed out", "Signed in without a plan"].map((label, i) => ({
    label, verified: false, limits: null,
    benefits: kinds.map((kind): Benefit => ({
      title: services[kind], state: "Outside plan", reason: i ? "Requires a Data API account" : "Sign in and obtain a plan",
    })),
  }));
  return [...guests, ...accounts];
}

export const accessFilters = ["All services", "Unavailable", "Outside plan", "Held", "Ready", "Differences"];
export function servicePairs(first: Benefit[], other: Benefit[], filter: string) {
  return first.map((a, i) => ({ a, b: other[i] })).filter(({ a, b }) => {
    if (filter === "Differences") return a.state !== b.state || a.reason !== b.reason;
    if (filter === "Unavailable") return a.state !== "Ready";
    return filter === "All services" || filter === a.state;
  });
}
