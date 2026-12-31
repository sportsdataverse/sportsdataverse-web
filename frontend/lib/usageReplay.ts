import { parseCsv } from "./csvProfile.ts";

type Daily = {
  date: string;
  attempts: number | null;
  successes: number | null;
  historical: number | null;
  exports: number | null;
  metadata: number | null;
  peak: number | null;
  partial: boolean;
};

export type UsageSeries = { start: string; reset: string; days: Daily[] };
const headers = "date,attempts,successes,historical,exports,metadata,peak,partial";
export const sampleUsage = [headers, ...Array.from({ length: 31 }, (_, index) => {
  const date = "2026-01-" + String(index + 1).padStart(2, "0");
  const calls = index === 21 ? 500 : index === 30 ? 10 : 100;
  return index === 1 ? date + ",0,0,0,0,0,0,false"
    : [date, calls, calls - 2, calls - 5, 3, 2, index === 2 ? "" : 10, index === 30].join(",");
}).filter((_, i) => i !== 4)].join("\n");

function utc(value: string) {
  const time = Date.parse(value);
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(time) || iso(time) !== value)
    throw new Error("Use valid UTC dates in YYYY-MM-DD format.");
  return time;
}

const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export function replay(text: string, start: string, reset: string, today = iso(Date.now())) {
  const first = utc(start), end = utc(reset);
  if (end <= first || end - first > 31 * 86400000) throw new Error("Use a billing window of 1–31 days ending at reset.");
  const sheet = parseCsv(text);
  const columns = headers.split(",").map(h => sheet.headers.indexOf(h));
  if (columns.includes(-1)) throw new Error("Include the sample headers. Leave unobserved peaks blank.");
  const records = new Map<string, Daily>();
  for (const row of sheet.rows) {
    const [date, ...cells] = columns.map(i => row[i].trim());
    const time = utc(date);
    if (time < first || time >= end) continue;
    if (records.has(date)) throw new Error("Merge repeated dates before replay.");
    const flag = cells.pop();
    if (date > today || !["true", "false"].includes(flag ?? "")) throw new Error("Check future dates and partial flags.");
    const [attempts, successes, historical, exports, metadata, peak] = cells.map((v, i) => {
      if (i === 5 && v === "") return 0;
      if (!/^\d{1,10}$/.test(v)) throw new Error("Use whole call counts up to ten digits.");
      return Number(v);
    });
    if (attempts !== historical + exports + metadata || successes > attempts || peak > attempts ||
        (cells[5] !== "" && attempts > peak * 1440)) throw new Error("Check totals and peak on " + date + ".");
    records.set(date, { date, attempts, successes, historical, exports, metadata,
      peak: cells[5] === "" ? null : peak, partial: date === today || flag === "true" });
  }
  if (!records.size) throw new Error("No entries within this billing window.");
  const days: Daily[] = [];
  for (let time = first; time < end; time += 86400000) {
    const date = iso(time);
    days.push(records.get(date) ?? { date, attempts: null, successes: null, historical: null,
      exports: null, metadata: null, peak: null, partial: false });
  }
  return { start, reset, days, outside: sheet.rows.length - records.size };
}

export function summarizeUsage({ days }: UsageSeries) {
  const observed = days.filter(d => d.attempts !== null);
  const full = observed.filter(d => !d.partial);
  const total = (key: Exclude<keyof Daily, "date" | "partial">) => observed.reduce((n, d) => n + (d[key] ?? 0), 0);
  const spikes = full.filter(d => {
    const peers = full.filter(p => p !== d && new Date(p.date).getUTCDay() === new Date(d.date).getUTCDay())
      .map(p => p.attempts!).sort((a, b) => a - b);
    if (peers.length < 2) return false;
    const mid = Math.floor(peers.length / 2);
    return d.attempts! > peers[mid] + peers[Math.floor((peers.length - 1) / 2)];
  }).map(d => d.date);
  return {
    spikes, missing: days.length - observed.length, partial: observed.length - full.length,
    mean: full.length ? full.reduce((n, d) => n + d.attempts!, 0) / full.length : null,
    peakDays: observed.filter(d => d.peak !== null).length, observed: observed.length,
    gap: total("attempts") - total("successes"), historical: total("historical"),
    exports: total("exports"), metadata: total("metadata"),
  };
}

// Only normalized dates, counts and fixed labels cross the download boundary.
export function replayCsv(series: UsageSeries) {
  const { spikes } = summarizeUsage(series);
  return [headers + ",coverage,peak_sample,above_typical", ...series.days.map(d =>
    [d.date, d.attempts, d.successes, d.historical, d.exports, d.metadata, d.peak, d.partial,
      d.attempts === null ? "missing" : d.partial ? "partial" : "full",
      d.peak === null ? "unknown" : "observed", spikes.includes(d.date)].join(","))].join("\r\n");
}
