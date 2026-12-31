import type { DisplayPlan } from "./planCatalog.ts";
import { csv } from "./csvRows.ts";

export type BudgetQuery = Record<string, string | string[] | undefined>;
export const examples = {
  "Nightly reports": [[2500, 1, 30], [10000, 1, 4], [0, 1, 1]],
  "Game days": [[5000, 144, 20], [12000, 24, 20], [500, 60, 10]],
  "Archive refresh": [[500000, 1, 1], [250000, 1, 1], [100000, 1, 1]],
};
export const fields = ["Rows per run", "Runs per day", "Active days"] as const;
export const maxima = [1000000, 1440, 31];
export const jobNames = ["Job A", "Job B", "Job C"];

function whole(raw: BudgetQuery[string], min: number, max: number, fallback: number) {
  if (raw === undefined) return fallback;
  if (typeof raw !== "string" || !/^\d{1,7}$/.test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max ? value : null;
}

export function readBudget(q: BudgetQuery) {
  const page = whole(q.page, 1, 100000, 1000);
  const reserve = whole(q.reserve, 0, 90, 10);
  const retries = whole(q.retries, 0, 100, 0);
  if (page === null || reserve === null || retries === null) return null;
  const jobs: number[][] = [];
  for (const [i, sample] of examples["Nightly reports"].entries()) {
    const values: number[] = [];
    for (const [j, fallback] of sample.entries()) {
      const n = whole(q["j" + i + j], j ? 1 : 0, maxima[j], fallback);
      if (n === null) return null;
      values.push(n);
    }
    jobs.push(values);
  }
  if (!jobs.some(([rows]) => rows)) return null;
  return { jobs, page, reserve, retries };
}

type Budget = NonNullable<ReturnType<typeof readBudget>>;

export function budgetLink({ jobs, page, reserve, retries }: Budget, plan?: DisplayPlan["name"], index?: number) {
  const params = new URLSearchParams({ page: String(page), retries: String(retries), reserve: String(reserve) });
  jobs.forEach((job, i) => job.forEach((n, j) => params.set("j" + i + j, String(n))));
  if (plan) params.set("plan", plan);
  const target = !plan ? "estimate" : index === undefined ? plan : plan + "-" + index;
  return "/data/budget?" + params + "#" + target;
}

export function jobEstimate(plan: DisplayPlan, b: Budget) {
  const size = Math.min(b.page, plan.maxRows ?? b.page);
  const allowance = (limit: number) => Math.floor(limit * (100 - b.reserve) / 100);
  const capacity = allowance(plan.monthlyCalls);
  const rate = allowance(plan.perMinute);
  const details = b.jobs.map(([rows, runs, days], i) => {
    const pages = Math.ceil(rows / size);
    const calls = pages + Math.ceil(pages * b.retries / 100);
    return { job: jobNames[i], rows, runs, days, pages, calls, month: calls * runs * days };
  });
  const month = details.reduce((sum, job) => sum + job.month, 0);
  const peak = details.reduce((sum, job) => sum + job.calls, 0);
  const staggered = Math.max(...details.map(job => job.calls));
  const daily = details.reduce((sum, job) => sum + job.calls * job.runs, 0);
  // Peak models ONE run of each job starting together. The daily check catches
  // impossible schedules even with perfect spacing. It is not a scheduler.
  const issues = [];
  if (month > capacity) issues.push("Monthly budget exceeded");
  if (daily > rate * 1440) issues.push("Too many calls per day");
  if (peak > rate) issues.push(staggered > rate ? "Spread runs over minutes" : "Separate job starts");
  return {
    plan, size, capacity, rate, details, month, peak, daily, staggered,
    remaining: capacity - month, minutes: rate ? Math.ceil(peak / rate) : null,
    issues, fits: !issues.length,
  };
}

/** Replace one job at a time. All other jobs retain their rows and frequency. */
export function jobCapacity(e: ReturnType<typeof jobEstimate>, b: Budget, index: number) {
  const job = e.details[index];
  const monthly = Math.floor((e.capacity - e.month + job.month) / (job.runs * job.days));
  const daily = Math.floor((1440 * e.rate - e.daily + job.calls * job.runs) / job.runs);
  const minute = e.rate - e.peak + job.calls;
  // calls = ceil(pages * (100 + retry%) / 100). Invert using integers.
  const rows = (calls: number) => Math.min(maxima[0],
    Math.floor(Math.max(0, calls) * 100 / (100 + b.retries)) * e.size);
  const calls = Math.min(monthly, daily, minute);
  const together = rows(calls);
  const conflicts = e.details.some((d, i) => i !== index && d.calls > e.rate);
  const separate = conflicts ? 0 : rows(Math.min(monthly, daily, e.rate));
  const limit = calls < 0 ? "Other jobs exceed budget" : together === maxima[0] ? "Input maximum" :
    [monthly === calls && "Monthly", daily === calls && "Busiest day", minute === calls && "Combined minute"]
      .filter(Boolean).join(" + ");
  const jobs = b.jobs.map(([count, runs, days], i) => [i === index ? together : count, runs, days]);
  const link = together !== job.rows && jobs.some(([count]) => count) && calls >= 0
    ? budgetLink({ ...b, jobs }, e.plan.name, index) : null;
  return { together, separate, change: together - job.rows, limit, link, monthly, daily, minute };
}

export function budgetCsv(plans: DisplayPlan[], b: Budget) {
  return csv(plans.flatMap(plan => {
    const e = jobEstimate(plan, b);
    return e.details.map(({ month, ...row }, i) => {
      const c = jobCapacity(e, b, i);
      return {
        plan: plan.label, verified_catalog: plan.verified, usd_month: plan.priceUsd, starting_price: !!plan.priceFrom,
        ...row, job_monthly_calls: month, requested_page: b.page, effective_page: e.size,
        retry_percent: b.retries, reserve_percent: b.reserve,
        total_monthly_calls: e.month, monthly_budget: e.capacity, remaining: e.remaining,
        combined_burst: e.peak, separate_burst: e.staggered, minute_budget: e.rate,
        busiest_day: e.daily, minimum_burst_minutes: e.minutes, checks: e.issues.join(" / ") || "Within modeled limits",
        combined_max_rows: c.together, separate_max_rows: c.separate, row_change: c.change, binding_limit: c.limit,
        monthly_calls_per_run_left: c.monthly, daily_calls_per_run_left: c.daily, minute_calls_left: c.minute,
      };
    });
  }));
}
