type Observations = {
  reset: string;
  days: { date: string; attempts: number | null; partial: boolean }[];
};

export function resetAfter(start: string, months = 1) {
  const d = new Date(start);
  const last = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0);
  return new Date(Math.min(last, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate())))
    .toISOString().slice(0, 10);
}

export function baseline(series: Observations) {
  // Date.UTC treats years 0–99 as 1900–1999. Reject them before expanding a month into days.
  if (!/^[1-8]\d{3}-\d\d-\d\d$/.test(series.reset) || !Number.isFinite(Date.parse(series.reset))) return null;
  const samples = series.days.flatMap(d => d.partial || d.attempts === null ? []
    : [{ weekday: new Date(d.date).getUTCDay(), calls: d.attempts }]);
  if (!samples.length) return null;
  const pattern = Array.from({ length: 7 }, (_, weekday) => {
    const group = samples.filter(s => s.weekday === weekday);
    const calls = (group.length >= 2 ? group : samples).map(s => s.calls);
    return {
      specific: group.length >= 2,
      low: Math.min(...calls),
      expected: Math.ceil(calls.reduce((a, b) => a + b, 0) / calls.length),
      high: Math.max(...calls),
    };
  });
  const end = resetAfter(series.reset);
  const days = [];
  for (let t = Date.parse(series.reset); t < Date.parse(end); t += 86400000) {
    const day = new Date(t);
    days.push({ date: day.toISOString().slice(0, 10), ...pattern[day.getUTCDay()] });
  }
  return { count: samples.length, pattern, days, end };
}

type Window = NonNullable<ReturnType<typeof baseline>>;
export type Policy = {
  budget: string; reserve: string; daily: string;
  effective: string; percent: string; backfill: string; date: string;
};

export function forecast(window: Window, p: Policy) {
  if (![p.budget, p.reserve, p.daily, p.backfill, p.percent].every(v => /^\d{1,9}$/.test(v))
    || !+p.budget || !+p.daily || +p.percent > 1000) {
    return "Use whole numbers up to nine digits, positive limits and a daily scale of 0–1,000%.";
  }
  if (![p.date, p.effective].every(date => window.days.some(d => d.date === date))) {
    return "Choose dates within the projected window.";
  }
  const daily = +p.daily, budget = +p.budget, reserve = +p.reserve, once = +p.backfill;
  let low = 0, total = 0, high = 0;
  const days = window.days.map(day => {
    const factor = day.date >= p.effective ? +p.percent : 100;
    const extra = day.date === p.date ? once : 0;
    const recurring = Math.ceil(day.expected * factor / 100);
    low += Math.ceil(day.low * factor / 100) + extra;
    high += Math.ceil(day.high * factor / 100) + extra;
    total += recurring + extra;
    return { date: day.date, recurring, calls: recurring + extra, total };
  });
  // Moving the import cannot repair recurring overload or a monthly deficit.
  const feasible = total + reserve <= budget && days.every(d => d.recurring <= daily);
  return {
    days, total, low, high,
    first: days.find(d => d.calls > daily || d.total > budget)?.date,
    consumed: total + reserve > budget ? total + reserve - budget : 0,
    earliest: feasible && once ? days.find(d => d.date >= p.date && d.recurring + once <= daily)?.date : undefined,
  };
}
