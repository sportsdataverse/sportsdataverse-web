import type { Projection } from "./projectForecast.ts";
import { csv } from "./csvRows.ts";

type Scope = Pick<Projection, "plan" | "firstMonthly" | "firstMinute"> & { months: { month: number; projects: number }[] };

export const costFields = {
  hourly: ["Time value (USD per hour)", 10000, ""],
  setup: ["One-time setup (hours)", 1000, "0"],
  monthly: ["Ongoing maintenance (minutes per month)", 10000, "0"],
  saved: ["Minutes saved per project each month", 1440, "0"],
  extra: ["Other costs (USD per month)", 10000, "0"],
} as const;
type Costs = { hourly: number | null; setup: number; monthly: number; saved: number; extra: number };

export function readCosts(form: FormData): Costs {
  function field(key: keyof Costs) {
    const raw = String(form.get(key) ?? "").trim();
    const [label, max] = costFields[key];
    const money = key === "hourly" || key === "extra";
    if (!(money ? /^\d{1,5}(\.\d{1,2})?$/ : /^\d{1,5}$/).test(raw) || +raw > max) {
      throw Error(label + " must be from 0 to " + max + (money ? " with up to two decimals." : " in whole units."));
    }
    return money ? Math.round(+raw * 100) : +raw;
  }
  return {
    hourly: String(form.get("hourly") ?? "").trim() ? field("hourly") : null,
    setup: field("setup"), monthly: field("monthly"), saved: field("saved"), extra: field("extra"),
  };
}

export function economics(report: Scope, costs: Costs) {
  const { plan, months } = report;
  const feasible = report.firstMonthly === null && report.firstMinute === null;
  const recurring = plan.priceUsd * 100 + costs.extra;
  const committed = recurring * months.length;
  const projectMonths = months.reduce((sum, m) => sum + m.projects, 0);
  const overhead = costs.setup * 60 + months.length * costs.monthly;
  const minutes = costs.saved * projectMonths - overhead;
  const allowed = feasible && !plan.priceFrom && costs.hourly !== null;
  // Keep cents × minutes as integers. Round only when presenting USD.
  const rate = costs.hourly ?? 0;
  const net = allowed ? minutes * rate - committed * 60 : null;
  const minimum = allowed && rate > 0 ? Math.ceil((committed * 60 + overhead * rate) / (rate * projectMonths)) : null;
  const minimumRate = allowed && minutes > 0 ? Math.ceil(committed * 60 / minutes) / 100 : null;
  const hasExpense = committed > 0 || overhead * rate > 0;
  let cumulative = -costs.setup * 60 * rate;
  let payback: number | null = null;
  if (allowed) for (const row of months) {
    cumulative += (row.projects * costs.saved - costs.monthly) * rate - recurring * 60;
    if (cumulative >= 0 && payback === null && hasExpense) payback = row.month;
  }
  return {
    feasible, hasExpense, projectMonths, minutes, committed: committed / 100,
    net: net === null ? null : Math.sign(net) * Math.round(Math.abs(net) / 60) / 100, payback, minimum, minimumRate,
    unitCost: feasible ? Math.round(committed / projectMonths) / 100 : null,
  };
}

export function economicsCsv(results: { report: Scope; estimate: ReturnType<typeof economics> }[], costs: Costs) {
  return csv(results.map(({ report, estimate }) => ({
    plan: report.plan.label, plan_limits_verified: report.plan.verified,
    price_floor: !!report.plan.priceFrom, monthly_plan_usd: report.plan.priceUsd,
    months: report.months.length, within_both_limits: estimate.feasible, project_months: estimate.projectMonths,
    time_value_usd_hour: costs.hourly === null ? null : costs.hourly / 100,
    setup_hours: costs.setup, maintenance_minutes: costs.monthly, minutes_saved_per_project: costs.saved,
    other_usd_per_month: costs.extra / 100, cash_cost_usd: estimate.committed, net_minutes: estimate.minutes,
    usd_per_project_month: estimate.unitCost?.toFixed(2), net_value_usd: estimate.net?.toFixed(2),
    minimum_usd_hour: estimate.minimumRate?.toFixed(2),
    first_cost_coverage_month: estimate.payback, minimum_minutes_per_project_month: estimate.minimum,
  })));
}
