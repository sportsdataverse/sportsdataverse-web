import { csv } from "./csvRows.ts";
import { jobEstimate } from "./jobBudget.ts";
import type { DisplayPlan } from "./planCatalog.ts";

export type Schedule = Parameters<typeof jobEstimate>[1];
export const demandFields = {
  projects: ["Starting projects", 1, 100, 3],
  additions: ["New projects per month", 0, 100, 1],
  sharing: ["Projects per shared refresh", 1, 100, 2],
  months: ["Forecast months", 1, 12, 6],
  otherCalls: ["Other calls per month", 0, 10000000, 0],
  otherPeak: ["Other calls in peak minute", 0, 10000000, 0],
} as const;
export type Demand = Record<keyof typeof demandFields, number>;

export function readDemand(form: FormData): Demand {
  const result = {} as Demand;
  for (const key of Object.keys(demandFields) as (keyof Demand)[]) {
    const [label, min, max] = demandFields[key];
    const raw = String(form.get(key));
    if (!/^\d{1,8}$/.test(raw) || +raw < min || +raw > max) throw Error(label + " must be a whole number from " + min + " to " + max + ".");
    result[key] = +raw;
  }
  if (result.otherPeak > result.otherCalls || (result.otherCalls > 0 && !result.otherPeak)) {
    throw Error("Include other peak calls if there is other traffic. They cannot exceed the other monthly total.");
  }
  return result;
}

export function projectForecast(plan: DisplayPlan, schedule: Schedule, d: Demand) {
  const base = jobEstimate(plan, schedule);
  // Reserve is withheld once for the account. Other calls already include
  // their own retries and the peak minute is part of that monthly total.
  const room = base.capacity - d.otherCalls;
  const burst = base.rate - d.otherPeak;
  const byMonth = Math.max(0, Math.floor(room / base.month));
  const byMinute = Math.max(0, Math.floor(burst / base.peak));
  const limit = Math.min(byMonth, byMinute);
  const binding = byMonth === byMinute ? "Monthly and minute" : byMonth < byMinute ? "Monthly" : "Minute";

  const months = Array.from({ length: d.months }, (_, i) => {
    const projects = d.projects + i * d.additions;
    const groups = Math.ceil(projects / d.sharing);
    const direct = d.otherCalls + projects * base.month;
    const directPeak = d.otherPeak + projects * base.peak;
    const calls = d.otherCalls + groups * base.month;
    const peak = d.otherPeak + groups * base.peak;
    return {
      month: i + 1, projects, groups, direct, directPeak, calls, peak,
      saved: direct - calls, remaining: base.capacity - calls, spare: base.rate - peak,
    };
  });
  const first = (test: (month: typeof months[number]) => boolean) => months.find(test)?.month ?? null;
  return {
    plan, size: base.size, capacity: base.capacity, rate: base.rate, byMonth, byMinute, binding,
    independentLimit: limit, sharedLimit: limit * d.sharing,
    firstDirect: first(m => m.direct > base.capacity || m.directPeak > base.rate),
    firstMonthly: first(m => m.remaining < 0), firstMinute: first(m => m.spare < 0),
    saved: months.reduce((sum,m) => sum + m.saved, 0),
    months,
  };
}
export type Projection = ReturnType<typeof projectForecast>;

export function projectCsv(reports: Projection[], schedule: Schedule, demand: Demand) {
  return csv(reports.flatMap(r => r.months.map(m => ({
    plan: r.plan.label, verified_limits: r.plan.verified, forecast_month: m.month, projects: m.projects,
    projects_per_refresh: demand.sharing, refresh_groups: m.groups, added_projects_per_month: demand.additions,
    schedule_rows_runs_days: schedule.jobs.map(t => t.join("/")).join(" | "),
    requested_page: schedule.page, effective_page: r.size, retries_pct: schedule.retries, reserve_pct: schedule.reserve,
    other_calls: demand.otherCalls, other_peak: demand.otherPeak,
    monthly_limit_after_reserve: r.capacity, minute_limit_after_reserve: r.rate,
    independent_calls: m.direct, independent_peak: m.directPeak, shared_calls: m.calls,
    shared_peak: m.peak, avoided_calls: m.saved, monthly_remaining: m.remaining, minute_remaining: m.spare,
    independent_project_limit: r.independentLimit, shared_project_limit: r.sharedLimit, binding_limit: r.binding,
    independent_first_excess: r.firstDirect, shared_first_monthly_excess: r.firstMonthly,
    shared_first_minute_excess: r.firstMinute,
  }))));
}
