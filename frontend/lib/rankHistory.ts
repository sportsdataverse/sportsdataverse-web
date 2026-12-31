import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { leagueSample, ranking, standings } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";

export const checkpoints = ["League dates", "Team dates", "Month ends"];

export const goals = ["1","2","3","5","10","15","20"];

type Snapshot = { date:string; rank:number|null; played:boolean; tied:string[] };
export function rankRuns(rows: Snapshot[], goal: number) {
  type Run = { start:string; finish:string; inside:boolean; count:number; idle:number; shared:number; best:number; worst:number };
  const runs: Run[] = [];
  let qualified = 0, met = 0;
  let current: Run | undefined;
  for (const {date,rank,played,tied} of rows) {
    if (rank === null) {
      current = undefined;
      continue;
    }
    const inside = rank <= goal;
    qualified++;
    if (inside) met++;
    if (!current || current.inside !== inside) {
      current = { start:date, finish:date, inside, count:0, idle:0, shared:0, best:rank, worst:rank };
      runs.push(current);
    }
    current.count++;
    current.finish = date;
    if (!played) current.idle++;
    if (tied.length) current.shared++;
    current.best = Math.min(current.best,rank);
    current.worst = Math.max(current.worst,rank);
  }
  const longest = (inside:boolean) => runs.reduce<Run|undefined>((best,r)=>
    r.inside===inside && r.count >= (best?.count ?? 0) ? r : best, undefined);
  return { runs, qualified, met, current, longestInside:longest(true), longestOutside:longest(false) };
}

export function rankHistory(search: Parameters<typeof standings>[0]) {
  // History supports targets outside the single-date standings menu.
  // Preserve all repeated filters for validation without mutating the request.
  const base = search instanceof URLSearchParams ? new URLSearchParams(search) : { ...search };
  if (base instanceof URLSearchParams) base.delete("goal");
  else delete base.goal;
  const report = standings(base);
  if (!report) return null;
  const { source, sample, through, min, focus } = report;
  const read = (name: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(name) : search[name];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  };
  const cadence = read("cadence", checkpoints[0]), at = read("at", "");
  const goal = read("goal","5");
  if (!goal || !goals.includes(goal)) return null;
  if (!cadence || !checkpoints.includes(cadence) || at === null) return null;
  const { dates, games } = leagueSample(String(source.year), sample, through)!;
  const played = games.filter(g => g.date <= through && g.code === focus.code);
  const active = new Set(played.map(g => g.date));
  const days = dates.filter(d => d <= through);
  const selected = days.filter((d, i) => cadence === "Team dates" ? active.has(d) :
    cadence === "Month ends" ? days[i+1]?.slice(0,7) !== d.slice(0,7) : true);

  let previous: number | null = null;
  const rows = selected.map(date => {
    const { teams, rows } = ranking(games, date, Number(min));
    const team = teams.find(t => t.code === focus.code)!;
    const rank = rows.find(t => t.code === focus.code)?.rank ?? null;
    const change = previous !== null && rank !== null ? previous - rank : null;
    previous = rank;
    return {
      date, team, rank, change, eligible: rows.length, played: active.has(date),
      tied: rows.filter(t => t.rank === rank && t.code !== focus.code).map(t => t.code),
    };
  });
  const index = at ? rows.findIndex(r => r.date === at) : rows.length - 1;
  if (at && index < 0) return null;
  const current = rows[index];
  const ranked = rows.filter(r => r.rank !== null);
  const extreme = (field: "rank" | "change", sign: number) => {
    let best: typeof current | undefined;
    for (const r of ranked) {
      const value = r[field];
      if (value !== null && (!best || (value - best[field]!) * sign >= 0)) best = r;
    }
    return best;
  };
  const gain = extreme("change", 1), drop = extreme("change", -1);
  const query = (date = "") => {
    const params = report.query();
    params.set("cadence", cadence);
    params.set("goal", goal);
    if (date) params.set("at", date);
    return params;
  };
  return {
    goal, progress: rankRuns(rows.slice(0,index+1), Number(goal)),
    report, rows, ranked, current, cadence, query, next: rows[index+1], prior: rows[index-1],
    best: extreme("rank", -1), worst: extreme("rank", 1),
    gain: (gain?.change ?? 0) > 0 ? gain : null, drop: (drop?.change ?? 0) < 0 ? drop : null,
    recent: rows.slice(Math.max(0, index - 11), index + 1),
    results: played.filter(g => g.date === current?.date),
  };
}

export function historyCsv(search: URLSearchParams) {
  const h = rankHistory(search);
  if (!h?.current || search.getAll("detail").length>1) return null;
  const { report: { source, sample, min, focus, through }, rows, query, cadence } = h;
  if (search.has("detail")) {
    if (search.get("detail") !== "runs" || !h.progress.runs.length) return null;
    return csv(h.progress.runs.map(r=>({
      season:source.year, team:focus.code, through, cadence, sample, minimum_games:Number(min),
      as_of:h.current.date, rank_goal:Number(h.goal), ...r,
      start_link:SITE+"/data/history?"+query(r.start)+"#results",
      finish_link:SITE+"/data/history?"+query(r.finish)+"#results",
      source:source.url, sha256:source.sha256, attribution:"ESPN via SportsDataverse", license,
    })));
  }
  return csv(rows.map(r => ({
    season: source.year, code: focus.code, sample, minimum_games: Number(min), through, cadence, date: r.date,
    rank: r.rank, places_gained: r.change, eligible_teams: r.eligible, tied_with: r.tied.join(" "),
    played: r.played, games: r.team.count, wins: r.team.wins, losses: r.team.losses, ties: r.team.ties,
    win_fraction: r.team.rate, mean_margin: r.team.margin,
    report: SITE + "/data/history?" + query(r.date) + "#results", source: source.url, sha256: source.sha256,
    scope: "Archived NBA club games including playoffs. Ties count half a win.", attribution: "ESPN via SportsDataverse", license,
  })));
}
