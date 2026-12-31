// Deliberately small, fictional and independent of production rates and entitlements.
export const teams = ["Harbor", "Grove", "River", "Summit", "Bay", "Plains"];
export const season = teams.flatMap((home, i) => teams.filter(t => t !== home).map((away, j) => {
  const id = i * (teams.length - 1) + j + 1;
  const score = 64 + (id * 7) % 23;
  const margin = (id % 2 ? 1 : -1) * (1 + id % 7);
  return { id, away, home, away_score: score, home_score: score + margin };
}));

export function exercise(team: string, close: boolean) {
  const rows = season.filter(g => (!team || team === g.home || team === g.away)
    && (!close || Math.abs(g.home_score - g.away_score) <= 3));
  return { team, close, rows, budget: Math.ceil(rows.length / 10) + 1 };
}
type Exercise = ReturnType<typeof exercise>;
type Page = { offset: number; limit: number };
type Entry = Page & { status: 200 | 429; ids: number[]; added: number; window: number };

export function validatePage(offset: string, limit: string, size: number): Page | null {
  if (!/^\d+$/.test(offset) || !/^\d+$/.test(limit)) return null;
  const start = Number(offset), count = Number(limit);
  return start < size && count >= 1 && count <= 10 ? { offset: start, limit: count } : null;
}

// A page starting at the first missing offset covers at least as many upcoming
// gaps as any equally sized page that covers that offset. Repeat until complete.
export function pageCount(missing: number[], limit: number) {
  let next = 0, calls = 0;
  for (const offset of missing) {
    if (offset < next) continue;
    next = offset + limit;
    calls++;
  }
  return calls;
}

export function progress(task: Exercise, entries: Entry[]) {
  const accepted = entries.filter(e => e.status === 200);
  const ids = accepted.flatMap(e => e.ids);
  const seen = new Set(ids);
  const missing = task.rows.flatMap((g, i) => seen.has(g.id) ? [] : [i]);
  const left = task.budget - accepted.length;
  const complete = !missing.length;
  const last = entries.at(-1);
  const blocked = last?.status === 429;
  const inWindow = accepted.filter(e => e.window === last?.window).length;
  const suggested = Array.from({ length: 10 }, (_, i) => i + 1)
    .find(n => pageCount(missing, n) <= left);
  return { left, complete, last, blocked, inWindow, suggested, missing, seen,
    repeats: ids.length - seen.size, finished: complete || !left };
}

export function nextRead(task: Exercise, entries: Entry[], page: Page, wait = false): Entry[] {
  const { last, blocked, inWindow, seen, finished } = progress(task, entries);
  if (finished || (blocked && !wait)) return entries;
  // Waiting after a 429 always replays the rejected request exactly.
  const { offset, limit } = last?.status === 429 ? last : page;
  if (!validatePage(String(offset), String(limit), task.rows.length)) return entries;
  const throttled = !wait && inWindow >= 2;
  const ids = throttled ? [] : task.rows.slice(offset, offset + limit).map(g => g.id);
  return [...entries, {
    offset, limit, status: throttled ? 429 : 200, ids,
    added: ids.filter(id => !seen.has(id)).length,
    window: (last?.window ?? 1) + Number(wait),
  }];
}

export function practiceLog(task: Exercise, entries: Entry[]) {
  const { complete, repeats, seen } = progress(task, entries);
  return JSON.stringify({
    synthetic: true, version: "page-practice-1", team: task.team || null, close: task.close,
    budget: task.budget, rows: task.rows.length, collected: seen.size, complete, repeats, entries,
  }, null, 2);
}

/** Rehearse with the same rules as a real practice click, without spending a read. */
export function recovery(task: Exercise, entries: Entry[]) {
  const steps = [];
  let run = entries;
  let state = progress(task, run);
  while (!state.finished) {
    const wait = state.blocked || state.inWindow >= 2;
    const page = { offset: state.missing[0], limit: 10 };
    const action = state.blocked ? "Retry" : wait ? "Advance" : "Read";
    run = nextRead(task, run, page, wait);
    state = progress(task, run);
    const e = state.last!;
    steps.push({
      source: "Synthetic practice", team: task.team || "All", close: task.close,
      action, minute: e.window, offset: e.offset, limit: e.limit, added: e.added,
      repeats: e.ids.length - e.added, missing: state.missing.length, calls_left: state.left,
    });
  }
  return { steps, remaining: state.missing, spare: state.left };
}
