import { csv } from "./workspaceQuery.ts";

export const patterns = ["Daily", "Weekdays", "Weekends", "Off"] as const;
type Job = { pattern: string; start: string; calls: string; runs: string; interval: string };
export type Schedule = { month: string; budget: string; rate: string; jobs: Job[] };
export const example: Schedule = {
  month: "2027-03", budget: "2000", rate: "30",
  jobs: [
    { pattern: "Weekdays", start: "09:00", calls: "18", runs: "2", interval: "60" },
    { pattern: "Daily", start: "09:00", calls: "16", runs: "2", interval: "60" },
    { pattern: "Weekends", start: "09:00", calls: "12", runs: "1", interval: "60" },
  ],
};

const whole = (s: string, max: number) => /^\d{1,9}$/.test(s) && +s > 0 && +s <= max;
const pad = (i: number) => String(i).padStart(2, "0");
const clock = (m: number) => pad(Math.floor(m / 60)) + ":" + pad(m % 60);

function readJobs(input: Schedule) {
  const jobs = [];
  if (input.jobs.length !== 3) return "Use three job slots.";
  for (const [i, row] of input.jobs.entries()) {
    if (row.pattern === "Off") continue;
    const name = "Job " + "ABC"[i];
    if (!patterns.some(p => p === row.pattern) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.start) ||
        !whole(row.calls, 100000) || !whole(row.runs, 1440) || !whole(row.interval, 1440)) {
      return name + " needs a valid time, 1–100,000 calls and 1–1,440 runs and minutes between starts.";
    }
    const [hour, minute] = row.start.split(":").map(Number);
    const start = hour * 60 + minute, runs = +row.runs, interval = +row.interval;
    const end = start + (runs - 1) * interval;
    if (end >= 1440) return name + " crosses midnight. Start earlier or reduce the run count or interval.";
    jobs.push({ name, pattern: row.pattern, start, end, runs, interval, calls: +row.calls });
  }
  return jobs.length ? jobs : "Enable at least one job.";
}

type Jobs = Exclude<ReturnType<typeof readJobs>, string>;

function starts(jobs: Jobs, pattern: string, gap: number, add: (minute: number, job: Jobs[number]) => void) {
  jobs.forEach((job, i) => {
    if (job.pattern !== "Daily" && job.pattern !== pattern) return;
    for (let j = 0; j < job.runs; j++) add(job.start + i * gap + j * job.interval, job);
  });
}

function day(jobs: Jobs, pattern: string, gap: number, rate: number) {
  const loads = new Array<number>(1440).fill(0);
  starts(jobs, pattern, gap, (minute, job) => { loads[minute] += job.calls; });
  const peak = Math.max(...loads);
  return {
    calls: loads.reduce((a, b) => a + b, 0), peak,
    firstPeak: peak ? clock(loads.indexOf(peak)) : "",
    over: loads.filter(n => n > rate).length,
    excess: loads.reduce((sum, n) => sum + Math.max(0, n - rate), 0),
  };
}

export function model(input: Schedule) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(input.month)) return "Choose a month from 2000 through 2099.";
  if (!whole(input.budget, 999999999) || !whole(input.rate, 1000000)) {
    return "Use whole calls from 1 to 999,999,999 per month and 1 to 1,000,000 per minute.";
  }
  const jobs = readJobs(input);
  if (typeof jobs === "string") return jobs;
  const [year, month] = input.month.split("-").map(Number);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dates = Array.from({ length: count }, (_, i) => ({
    date: input.month + "-" + pad(i + 1),
    weekend: [0, 6].includes(new Date(Date.UTC(year, month - 1, i + 1)).getUTCDay()),
  }));
  const budget = +input.budget, rate = +input.rate;
  function simulate(active: Jobs, gap: number) {
    const weekdays = day(active, "Weekdays", gap, rate), weekends = day(active, "Weekends", gap, rate);
    let total = 0, over = 0;
    const days = dates.map(({ date, weekend }) => {
      const detail = weekend ? weekends : weekdays;
      total += detail.calls;
      over += detail.over;
      return { date, ...detail, remaining: budget - total };
    });
    const peak = Math.max(weekdays.peak, weekends.peak);
    return { days, total, peak, over, gap, first: days.find(d => d.peak === peak)!,
      excess: days.reduce((sum, d) => sum + d.excess, 0) };
  }

  // Only shifts preserving all runs on the same UTC dates are candidates.
  const current = simulate(jobs, 0);
  let best = current;
  for (let gap = 1; gap <= 60 && jobs.length > 1; gap++) {
    if (jobs.some((j, i) => j.end + i * gap >= 1440)) break;
    const alt = simulate(jobs, gap);
    if (alt.over < best.over || (alt.over === best.over && alt.peak < best.peak)) best = alt;
  }
  const breakdown = jobs.map((job, i) => {
    const active = dates.filter(d => job.pattern === "Daily" || job.pattern === (d.weekend ? "Weekends" : "Weekdays")).length;
    return { ...job, active, proposed: clock(job.start + i * best.gap), monthly: active * job.calls * job.runs };
  });
  return { current, best, budget, rate, breakdown };
}

export type Workload = Exclude<ReturnType<typeof model>, string>;
export const views = ["Over limit", "Multiple jobs", "All starts"] as const;

export function minutes({ current, best, breakdown, rate }: Workload, date: string, view: string) {
  if (!current.days.some(d => d.date === date)) return [];
  const pattern = [0, 6].includes(new Date(date).getUTCDay()) ? "Weekends" : "Weekdays";
  function schedule(gap: number) {
    const rows = Array.from({ length: 1440 }, () => ({ calls: 0, jobs: [] as string[] }));
    starts(breakdown, pattern, gap, (time, job) => {
      rows[time].jobs.push(job.name + " (" + job.calls + ")");
      rows[time].calls += job.calls;
    });
    return rows;
  }
  const revised = schedule(best.gap);
  return schedule(0).flatMap((a, i) => {
    const b = revised[i];
    if (!a.calls && !b.calls) return [];
    if (view === views[0] && Math.max(a.calls, b.calls) <= rate) return [];
    if (view === views[1] && Math.max(a.jobs.length, b.jobs.length) < 2) return [];
    return [{
      date_utc: date, minute_utc: clock(i), minute_limit: rate, gap_minutes: best.gap,
      jobs: a.jobs.join(" + "), calls: a.calls, excess: Math.max(0, a.calls - rate),
      suggested_jobs: b.jobs.join(" + "), suggested_calls: b.calls, suggested_excess: Math.max(0, b.calls - rate),
    }];
  });
}

export const minuteCsv = (rows: ReturnType<typeof minutes>) => csv(rows);
export function dailyCsv({ current, best, budget, rate }: Workload) {
  return csv(current.days.map((d, i) => ({
    date_utc: d.date, calls: d.calls, monthly_budget: budget, remaining: d.remaining,
    minute_limit: rate, peak: d.peak, first_peak_utc: d.firstPeak, minutes_over: d.over,
    gap_minutes: best.gap, revised_peak: best.days[i].peak,
    revised_first_peak_utc: best.days[i].firstPeak, revised_minutes_over: best.days[i].over,
  })));
}

export function jobCsv({ current, breakdown }: Workload) {
  return csv(breakdown.map(j => ({
    month: current.days[0].date.slice(0, 7), job: j.name, pattern: j.pattern, days: j.active,
    start_utc: clock(j.start), proposed_start_utc: j.proposed, calls_per_run: j.calls,
    runs_per_day: j.runs, interval_minutes: j.interval, monthly_calls: j.monthly,
  })));
}
