import { resetAfter } from "./usageForecast.ts";
import { csv } from "./csvRows.ts";

export const scheduleExample = {
  start: "2027-01-01", deadline: "2027-01-15", from: "08:00", to: "08:15",
  outage: "", resume: "", weekdays: true, first: "20000", second: "10000",
  memory: "8", bytes: "1024", page: "1000", allowance: "2000", recurring: "1900", fail: "0",
};
export type Schedule = typeof scheduleExample;
type Chunk = {
  source: string; chunk: number; rows: number; calls: number;
  start_utc: string; finish_utc: string; result: string; cycle: string;
};

const stamp = (t: number) => new Date(t).toISOString().slice(0, 16);
function date(value: string) {
  const t = Date.parse(value + "T00:00Z");
  return /^[2-8]\d{3}-\d\d-\d\d$/.test(value) && Number.isFinite(t) && stamp(t).startsWith(value) ? t : NaN;
}
function minute(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? +value.slice(0, 2) * 60 + +value.slice(3) : NaN;
}
function instant(value: string) {
  return value[10] === "T" ? date(value.slice(0, 10)) + minute(value.slice(11)) * 60000 : NaN;
}

export function schedule(p: Schedule) {
  const start = date(p.start), end = date(p.deadline);
  const from = minute(p.from), to = minute(p.to);
  const outage = instant(p.outage), resume = instant(p.resume);
  if (!(start <= end && end - start < 366 * 86400000 && from < to))
    return "Choose 1–366 days from the first reset, with opening before closing on the same UTC day.";
  if ((p.outage || p.resume) && !(outage < resume)) return "Set both blackout times in increasing order or clear both.";
  if (![p.memory, p.bytes, p.page, p.first, p.allowance].every(v => /^[1-9]\d{0,8}$/.test(v)) ||
      ![p.second, p.recurring, p.fail].every(v => /^\d{1,9}$/.test(v)))
    return "Use positive whole numbers up to nine digits. Source B, reserved calls and failed chunk can be zero.";

  const sources = [{ id: "A", left: +p.first, index: 1 }, { id: "B", left: +p.second, index: 1 }].filter(s => s.left);
  const free = +p.allowance - +p.recurring;
  const rows = Math.min(Math.floor(+p.memory * 1048576 / (sources.length * +p.bytes)), (to - from) * +p.page, free * +p.page);
  if (free < 1) return "Recurring work consumes the whole allowance. Reduce the reserve or increase the allowance.";
  if (!rows) return "Raise the memory budget to fit a row per source.";
  if (+p.fail > Math.ceil(+p.first / rows)) return "Source A has only " + Math.ceil(+p.first / rows) + " chunks.";
  if (sources.reduce((n, s) => n + Math.ceil(s.left / rows), 0) > 4000)
    return "Over 4,000 chunks. Increase capacity or shorten the import.";

  const runs: Chunk[] = [];
  let period = 1, cycle = p.start, reset = resetAfter(p.start), balance = free;
  let lostCalls = 0, blocked = 0, skipped = 0, weekends = 0;
  for (let day = start; day <= end && sources.some(s => s.left); day += 86400000) {
    if (day >= date(reset)) {
      cycle = reset;
      reset = resetAfter(p.start, ++period);
      balance = free;
    }
    if (p.weekdays && [0, 6].includes(new Date(day).getUTCDay())) {
      weekends++;
      continue;
    }
    const close = day + to * 60000;
    let time = day + from * 60000;
    while (time < close) {
      // Independent sources start together. The next round waits for both buffers.
      let next = time;
      for (const s of sources) {
        if (!s.left) continue;
        const size = Math.min(s.left, rows);
        const calls = Math.ceil(size / +p.page);
        const finish = time + calls * 60000;
        if (calls > balance || finish > close || (time < resume && finish > outage)) continue;
        const failed = s.id === "A" && s.index === +p.fail && !lostCalls;
        runs.push({ source: s.id, chunk: s.index, rows: size, calls, start_utc: stamp(time), finish_utc: stamp(finish),
          result: failed ? "Failed" : "Completed", cycle });
        balance -= calls;
        if (failed) lostCalls = calls;
        else {
          s.left -= size;
          s.index++;
        }
        next = Math.max(next, finish);
      }
      if (next === time) {
        if (!sources.some(s => s.left)) break;
        if (sources.every(s => !s.left || Math.ceil(Math.min(s.left, rows) / +p.page) > balance)) {
          blocked++;
          break;
        }
        if (time < resume && outage < close) {
          skipped++;
          time = resume;
          continue;
        }
        break;
      }
      time = next;
    }
  }
  const remaining = sources.reduce((sum, s) => sum + s.left, 0);
  return {
    runs, rows, remaining, blocked, skipped, weekends, lostCalls, period,
    calls: runs.reduce((n, r) => n + r.calls, 0),
    finish: runs.reduce((t, r) => t < r.finish_utc ? r.finish_utc : t, ""),
  };
}

export function runSheet(chunks: Chunk[]) {
  return csv(chunks);
}
