import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { clubGames, restFilters, restReport, restTotals, type RestSearch } from "./restReport.ts";
import { csv } from "./workspaceQuery.ts";

const metrics = ["Margin", "Win %", "Scored", "Allowed"] as const;
export const formFilters = {
  team: restFilters.team, season: restFilters.season, side: ["All", ...restFilters.side],
  rest: ["All", ...restFilters.rest], length: ["3", "5", "10", "15", "20"], metric: [...metrics],
};
const defaults = { team: "Boston Celtics", season: "2025", side: "All", rest: "All", length: "10", metric: "Margin" };
type Games = NonNullable<ReturnType<typeof restReport>>["rows"];
type Metric = typeof metrics[number];

function summary(games: Games) {
  const record = restTotals(games);
  return {
    ...record, first: games[0].date, last: games.at(-1)!.date, end: games.at(-1)!.ref,
    Margin: record.mean!, "Win %": (record.wins + record.ties / 2) * 100 / games.length,
    Scored: games.reduce((n,g) => n + g.points, 0) / games.length,
    Allowed: games.reduce((n,g) => n + g.allowed, 0) / games.length,
  };
}

export function rollingForm(search: RestSearch | URLSearchParams) {
  function read(key: string, fallback = "") {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  }
  const filters = { ...defaults };
  for (const key of Object.keys(filters) as (keyof typeof filters)[]) {
    const selected = read(key, defaults[key]);
    if (!selected || !(formFilters[key] as string[]).includes(selected)) return null;
    filters[key] = selected;
  }
  const { team, season, rest, side } = filters;
  const metric = filters.metric as Metric;
  const length = Number(filters.length);
  const report = restReport({ team, season, side: side === "All" ? "" : side, rest: rest === "All" ? "" : rest });
  if (!report) return null;
  const schedule = clubGames.filter(g => g.season === report.source.year);
  if (!schedule.length) return null;
  const first = schedule[0].date, last = schedule.at(-1)!.date;
  const through = read("through");
  if (through === null || (through && (!/^\d{4}-\d\d-\d\d$/.test(through) || through < first || through > last ||
    !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10) !== through))) return null;
  const games = report.rows.filter(g => !through || g.date <= through);
  // Advance one matching game at a time. Rest derives from the original schedule.
  const windows = games.slice(length - 1).map((_, i) => summary(games.slice(i, i + length)));
  const end = read("end");
  const index = end === "" ? windows.length - 1 : windows.findIndex(w => w.end === end);
  if (end === null || (end && index < 0)) return null;
  const current = windows[index];
  const prior = windows[index - length];
  const value = (w: typeof windows[number]) => w[metric];
  const extremes = (direction: number) => windows.length ? windows.reduce((best, w) =>
    direction * (value(w) - value(best)) >= 0 ? w : best) : null;
  const query = (ref = "") => new URLSearchParams({ ...filters, through, ...(ref && { end: ref }) });
  return {
    filters, source: report.source, metric, length, through, first, last, games, windows, index,
    current, prior, previous: windows[index - 1], next: windows[index + 1],
    high: extremes(1), low: extremes(-1), value, query,
    baseline: current ? summary(games.slice(0, index + length)) : null,
    sample: current ? games.slice(index, index + length) : [],
    dropped: index > 0 ? games[index - 1] : null,
    recent: windows.slice(Math.max(0, index - 11), index + 1),
  };
}

export function formCsv(search: URLSearchParams) {
  const report = rollingForm(search);
  if (!report?.current || search.getAll("detail").length > 1) return null;
  const { filters, through, query, source, sample, current, windows, length, value } = report;
  const credit = { source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  const link = (ref: string) => SITE + "/data/form?" + query(ref) + "#results";
  if (search.has("detail")) {
    if (search.get("detail") !== "games") return null;
    return csv(sample.map(g => ({
      ...filters, through, date: g.date, opponent: g.opponent, designation: g.side, days_off: g.daysOff,
      points: g.points, allowed: g.allowed, margin: g.margin, game: SITE + "/data/lookup?record=" + g.ref + "#record",
      report: link(current.end), ...credit,
    })));
  }
  return csv(windows.map((w, i) => ({
    ...filters, through, first: w.first, last: w.last, wins: w.wins, losses: w.losses, ties: w.ties,
    win_pct: w["Win %"], points_per_game: w.Scored, allowed_per_game: w.Allowed, mean_margin: w.Margin,
    change_vs_previous_window: i ? value(w) - value(windows[i - 1]) : null,
    change_vs_previous_block: i >= length ? value(w) - value(windows[i - length]) : null,
    report: link(w.end), ...credit,
  })));
}
