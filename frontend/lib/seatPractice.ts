import { access, eligibility, members, reports, seats, type Seat } from "./sharePractice.ts";

// A glass-box exercise. Each simulated request checks the current membership,
// even when the test tab still has its old view link.
export function moveSeat(actor: Seat, from: Seat, to: Seat | null) {
  if (eligibility(actor) || seats[actor].role !== "owner") return null;
  const errors: string[] = [];
  const affected = reports.filter(r => access(from, r, "none").read);
  const duties = reports.filter(r => r.keeper === from);
  if (eligibility(from)) errors.push("Choose an active North seat.");
  if (seats[from].role === "owner" && !members.some(p =>
    p !== from && !eligibility(p) && seats[p].role === "owner")) errors.push("North must retain an owner.");
  if (to && (from === to || eligibility(to) || seats[to].role === "viewer")) {
    errors.push("Choose another North editor or owner.");
  }
  for (const r of duties) {
    if (!to || to === from || eligibility(to) || seats[to].role === "viewer") {
      errors.push(r.name + " would have no maintainer.");
    } else if (!seats[to].sources.some(s => s === r.source)) {
      errors.push(to + " lacks " + r.source + " for " + r.name + ".");
    }
  }
  const allowed = !errors.length;
  return {
    from, to, allowed, errors,
    affected: affected.map(r => r.name),
    activeLinks: reports.filter(r => r.shared === from).map(r => r.name),
    duties: duties.map(r => ({ project: r.name, job: r.job, sharedWith: r.shared, required: r.source })),
    events: allowed ? ["Membership removed", "Old links rechecked"] : ["Transfer blocked"],
  };
}

export function simulateMove(actor: Seat, from: Seat, to: Seat | null, now = () => performance.now()) {
  const plan = moveSeat(actor, from, to);
  if (!plan?.allowed) return null;
  const openTabs = reports.filter(r => access(from, r, "view").read);
  const start = now();
  const revoked = new Set<Seat>([from]);
  const reopened = openTabs.filter(r => access(from, r, "view", revoked.has(from) ? from : undefined).read);
  return {
    ...plan, elapsedMs: now() - start, tabsChecked: openTabs.length, reopened: reopened.length,
    events: [...plan.events, reopened.length ? "Stale access detected" : "Revocation confirmed"],
  };
}
