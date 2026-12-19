"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { Plus, TrendingUp, X } from "lucide-react";
import { Button } from "@components/ui/button";
import { TREND_SPORTS } from "@content/trends";
import { trendsViewParams, type TrendsView } from "@lib/platform/viewState";
import { loadSequencer } from "@lib/platform/wp";
import { apiRows, releaseAssetsFetcher } from "@lib/platform/queryRun";
import {
  MAX_TRENDS_TEAMS,
  addTeam,
  bandWithin,
  capPanels,
  displayDecimals,
  lastPlayedWeek,
  loadGroupList,
  loadLeague,
  pickGroup,
  pickSlots,
  rankColumn,
  releaseKey,
  removeTeam,
  statColumns,
  statGroups,
  teamNameLookup,
  type BandPoint,
  type TeamGroup,
  type TrendPicks,
} from "@lib/platform/trends";
import { qi, trendQueries } from "@lib/platform/trendQueries";
import useUrlMirror from "@hooks/useUrlMirror";
import {
  BandSwatch, ContextSwatch, SmallMultiples, TrendChart, TrendsLegend, xText,
  type Panels, type TrendSeries,
} from "@components/platform/TrendCharts";

/**
 * SP+-Trends-style team trends: sport → up to six teams → stat, one line per
 * team in a fixed categorical slot. Hoops (long team_season_stats) chart
 * every season file; the CFB/NFL weekly frames (wide, one column per stat)
 * chart one season by week. Release parquet queried in-browser via DuckDB +
 * range proxy; CFB/NFL rating ids are named from a Data API team table. Under
 * the lines, the league mean ± 1 sd per x from the same files; beside a value,
 * the producer's rank where the row carries one. Small multiples draw one
 * panel per team of a conference or division, on one y scale.
 */

const DATA_REPO = "sportsdataverse/sportsdataverse-data";

/** A refused pick, the charted teams with no rows for the stat, a stat the
 *  season's file does not carry, charted seasons with no D-I list, or a
 *  conference or division list that failed to load or is empty (`groupList`
 *  is the whole sentence). */
type Note =
  | { refused: string }
  | { label: string; missing: string[] }
  | { absentStat: string }
  | { noGroups: number[] }
  | { groupList: string };

function noteText(note: Note): string {
  if ("refused" in note) return `${MAX_TRENDS_TEAMS} teams at most, one per colour. Remove one to add ${note.refused}.`;
  if ("absentStat" in note) return `${note.absentStat} is not in this season's file. Pick another stat.`;
  if ("noGroups" in note) return `No D-I team list for ${note.noGroups.join(", ")}: no band there.`;
  if ("groupList" in note) return note.groupList;
  return `No ${note.label} for ${note.missing.join(", ")}.`;
}

/** A release asset (a source's season file, or its groups file) through the
 *  member-gated range proxy. */
function proxyUrl(release: { tag: string }, asset: string): string {
  return `${window.location.origin}/api/platform/datasets/file?repo=${encodeURIComponent(DATA_REPO)}&tag=${encodeURIComponent(release.tag)}&asset=${encodeURIComponent(asset)}`;
}

export default function TrendsClient({ initial }: { initial: TrendsView }) {
  const [sportKey, setSportKey] = useState(initial.sport);
  const [teamOptions, setTeamOptions] = useState<string[]>([]);
  const [stats, setStats] = useState<{ name: string; label: string }[]>([]);
  // Release team-key cell → name, for a source whose team column is an id.
  const [nameOf, setNameOf] = useState<Map<string, string> | null>(null);
  // A weekly file's last played week: later weeks are a forward-filled tail.
  const [lastWeek, setLastWeek] = useState(Infinity);
  const [season, setSeason] = useState(initial.season);
  // Picks by position = colour slot (see lib/platform/trends.ts). The ref is
  // the live value for a chart that lands after a removal made while loading.
  const [picked, setPicked] = useState<TrendPicks>(initial.teams);
  const pickedRef = useRef(initial.teams);
  const [pending, setPending] = useState("");
  const [stat, setStat] = useState(initial.stat);
  // Overlay (one chart, up to six teams) or small multiples (a panel per team
  // of `group`, a groups-file id; blank until the default is resolved).
  const [view, setView] = useState(initial.view);
  const [group, setGroup] = useState(initial.group);
  // Each loaded file's conferences or divisions, keyed by sport and file: a
  // run that a switch overtook still stores its list under its own key.
  const [groupLists, setGroupLists] = useState<ReadonlyMap<string, TeamGroup[]>>(new Map());
  const [panels, setPanels] = useState<Panels | null>(null);
  // A shared link charts itself once its team + stat lists have loaded (small
  // multiples need only the stat). Disarms on a match, a no-match, a load
  // failure and a manual sport switch (see the onClick below) — never left
  // armed to misfire against a later, unrelated sport's lists.
  const autoRun = useRef(Boolean(initial.stat && (initial.view === "multiples" || initial.teams.length)));
  const [chart, setChart] = useState<{
    label: string;
    season: string;
    series: TrendSeries[];
    band: BandPoint[];
    meanDigits?: number;
  } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A sport switch abandons an in-flight chart: only the newest run may touch the status.
  const [runs] = useState(loadSequencer);

  const sport = useMemo(
    () => TREND_SPORTS.find((s) => s.key === sportKey) ?? TREND_SPORTS[0],
    [sportKey]
  );

  const { data: assets } = useSWR(
    `/api/platform/datasets/assets?repo=${encodeURIComponent(DATA_REPO)}&tag=${encodeURIComponent(sport.tag)}`,
    releaseAssetsFetcher
  );

  const seasonAssets = useMemo(
    () =>
      (assets ?? [])
        .map((a) => a.name)
        .filter((n) => n.startsWith(sport.assetPrefix) && n.endsWith(".parquet"))
        .sort(),
    [assets, sport]
  );

  // A by-week source charts one season's file: the linked season when the
  // release has it, else the newest.
  const weekly = sport.xAxis === "week";
  const xName = weekly ? "week" : "season";
  const weekLabel = weekly ? sport.weekLabel : undefined;
  const seasons = seasonAssets.map((a) => a.slice(sport.assetPrefix.length, -".parquet".length)).filter((y) => /^\d{4}$/.test(y));
  const activeSeason = weekly && seasons.length ? (seasons.includes(season) ? season : seasons[seasons.length - 1]) : "";
  const listAsset = weekly
    ? activeSeason && `${sport.assetPrefix}${activeSeason}.parquet`
    : seasonAssets[seasonAssets.length - 1] ?? "";
  // Group membership is the listed file's season: the chosen one (weekly), or
  // the newest (hoops, whose panels still span every season).
  const listSeason = listAsset.slice(sport.assetPrefix.length, -".parquet".length);
  const groupsKey = `${sport.key}|${listAsset}`;
  const levelName = sport.groups.level === "division_id" ? "Division" : "Conference";

  // Populate team + stat dropdowns from the newest (or the chosen) season file.
  useEffect(() => {
    if (!listAsset) return;
    let cancelled = false;
    (async () => {
      const { runQuery } = await import("@lib/platform/duckdb");
      setBusy("Loading teams & stats…");
      setError(null);
      try {
        const src = `read_parquet('${proxyUrl(sport, listAsset)}')`;
        const c = sport.cols;
        let teams: string[];
        let statList: { name: string; label: string }[];
        let lookup: Map<string, string> | null = null;
        let last = Infinity;
        if (sport.format === "long") {
          const [teamRes, statRes] = [
            await runQuery(`SELECT DISTINCT ${qi(c.team)} FROM ${src} WHERE ${qi(c.team)} IS NOT NULL ORDER BY 1`, 1000),
            await runQuery(`SELECT DISTINCT ${qi(c.stat ?? "stat_name")}, stat_display_name FROM ${src} ORDER BY 2`, 300),
          ];
          teams = teamRes.rows.map((r) => r[0] ?? "").filter(Boolean);
          statList = statRes.rows.map((r) => ({ name: r[0] ?? "", label: r[1] ?? r[0] ?? "" })).filter((s) => s.name);
        } else {
          const [keyRes, described] = [
            await runQuery(`SELECT DISTINCT ${qi(c.team)} FROM ${src} WHERE ${qi(c.team)} IS NOT NULL ORDER BY 1`, 1000),
            await runQuery(`DESCRIBE SELECT * FROM ${src}`, 2000),
          ];
          const [n, t] = [described.columns.indexOf("column_name"), described.columns.indexOf("column_type")];
          statList = statColumns(described.rows.map((r) => ({ name: r[n] ?? "", type: r[t] ?? "" })), c).map((name) => ({ name, label: name }));
          if (c.week && c.games) {
            // sum() is a HUGEINT, which DuckDB-WASM hands back as an object: cast it.
            const played = await runQuery(
              `SELECT ${qi(c.week)} w, CAST(sum(${qi(c.games)}) AS BIGINT) g FROM ${src} GROUP BY 1`,
              100
            );
            last = lastPlayedWeek(played.rows.map((r) => ({ week: Number(r[0]), gamesTotal: Number(r[1]) })));
          }
          // Keys stay the release's own strings in SQL; a number key must be
          // all digits before it joins the Data API's numeric ids.
          const keys = keyRes.rows.map((r) => r[0] ?? "").filter(Boolean);
          if (sport.names) {
            const { schema, table, key, name, keyType } = sport.names;
            const rows = await apiRows({ schema, table, select: `${key},${name}`, limit: "5000" });
            const ids = keys.map((k) => releaseKey(k, keyType));
            const byId = teamNameLookup(ids, rows, sport.names);
            lookup = new Map(keys.map((k, i) => [k, byId.get(ids[i]) ?? k]));
            teams = [...lookup.values()];
          } else teams = keys;
          teams.sort((a, b) => a.localeCompare(b));
        }
        if (cancelled) return;
        setTeamOptions(teams);
        setStats(statList);
        setNameOf(lookup);
        setLastWeek(last);
        // A link or a season switch whose picks are all missing from this file
        // (a season they did not play): name them rather than leave the chart
        // empty. Otherwise the effect below charts once these lists land.
        const picks = pickedRef.current.filter((t): t is string => t !== null);
        const shown = statList.find((x) => x.name === stat);
        if (autoRun.current && stat && !shown) {
          // the chosen stat is not in this season's file: say so, don't chart blank
          autoRun.current = false;
          setNote({ absentStat: stat });
        } else if (autoRun.current && view === "overlay" && shown && picks.length && !picks.some((t) => teams.includes(t))) {
          autoRun.current = false;
          setNote({ label: shown.label, missing: picks });
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          autoRun.current = false; // the list load failed: nothing to chart
        }
      } finally {
        if (!cancelled) setBusy(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listAsset, sport.tag]);

  useUrlMirror(trendsViewParams({ sport: sportKey, teams: picked, stat, season: weekly ? activeSeason || season : "", view, group }));

  function setPicks(next: TrendPicks) {
    pickedRef.current = next;
    setPicked(next);
  }

  /** Add the pending pick and re-chart, so chips, URL and chart agree. */
  function addPending() {
    if (!pending) return;
    const next = addTeam(picked, pending);
    setPending("");
    if (next.refused) {
      setNote({ refused: pending });
      return;
    }
    setPicks(next.teams);
    setNote(null);
    // The overlay re-charts; a panel's colour follows its pick without a query.
    if (stat && view === "overlay") void run({ picks: next.teams });
  }

  /** A panel (or a "+N more" name) adds its team to the overlay's picks, under
   *  the same 6-team cap; the view stays on the panels. */
  function addToOverlay(team: string) {
    const next = addTeam(pickedRef.current, team);
    if (next.refused) {
      setNote({ refused: team });
      return;
    }
    setPicks(next.teams);
    setNote((n) => (n && "refused" in n ? null : n));
  }

  function dropTeam(team: string) {
    setPicks(removeTeam(picked, team));
    // A gap, not a shift: the rest keep their positions, so their colours.
    setChart((c) => (c ? { ...c, series: c.series.filter((s) => s.team !== team) } : c));
    setNote((n) => {
      if (!n || "refused" in n) return null; // a refused pick now has room
      if (!("missing" in n)) return n; // dropping a team doesn't bring these back
      const missing = n.missing.filter((t) => t !== team);
      return missing.length ? { ...n, missing } : null;
    });
  }

  const { leagueRows, longPoints, widePoints, groupRows } = trendQueries({
    sport, seasonAssets, listAsset, lastWeek, stat, nameOf, proxyUrl,
  });

  /**
   * Small multiples: the season's groups (loaded once per file), the group to
   * draw (lib `pickGroup`), then every member's points in ONE query and the
   * same league band as the overlay. With no stat yet, only the group list
   * loads, for the picker. Each await is checked against the run ticket, so a
   * sport, season, stat or group switch never paints stale panels.
   */
  async function runPanels(wanted: string) {
    const ticket = runs.next();
    const charting = stats.some((s) => s.name === stat);
    setBusy(charting ? "Charting…" : "Loading groups…");
    setError(null);
    setPanels(null);
    if (charting) setNote(null); // else keep a note about the missing stat
    try {
      const { runQuery } = await import("@lib/platform/duckdb");
      // The group list is auxiliary: if it fails the page says so, the overlay
      // still works, and the next Chart it retries (a failure is not stored).
      const key = groupsKey;
      const got = await loadGroupList(groupLists.get(key) ?? null, () => groupRows(runQuery));
      // Stored even if a switch overtook this run: it is keyed to its own file.
      if (got.store) setGroupLists((m) => new Map(m).set(key, got.list));
      if (!runs.isLatest(ticket)) return;
      if ("failed" in got) {
        console.warn(`Trends: no ${levelName.toLowerCase()} list (${got.failed})`);
        setNote({ groupList: `Couldn't load the ${levelName.toLowerCase()} list. Try again.` });
        return;
      }
      const g = pickGroup(got.list, wanted, pickedRef.current);
      if (!g) {
        setNote({ groupList: `No ${levelName.toLowerCase()} list for ${listSeason}: small multiples need one. The overlay still works.` });
        return;
      }
      setGroup(g.id);
      if (!charting) return;
      const label = stats.find((s) => s.name === stat)?.label ?? stat;
      const league = await loadLeague(() => leagueRows(runQuery));
      if (!runs.isLatest(ticket)) return;
      if (league.failed) console.warn(`Trends: no league band (${league.failed})`);
      const byTeam =
        sport.format === "wide" ? await widePoints(runQuery, g.teams, null, league.of) : await longPoints(runQuery, g.teams);
      if (!runs.isLatest(ticket)) return;
      const series = g.teams.flatMap((team) => {
        const points = byTeam.get(team);
        return points?.length ? [{ team, points }] : [];
      });
      setPanels({ label, season: listSeason, group: g, series, band: league.band });
      const missing = g.teams.filter((t) => !byTeam.has(t));
      if (missing.length) setNote({ label, missing });
    } catch (e) {
      if (runs.isLatest(ticket)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (runs.isLatest(ticket)) setBusy(null);
    }
  }

  /** Chart what the view shows: the overlay of the picks, or a group's panels. */
  function run(opts: { picks?: TrendPicks; view?: TrendsView["view"]; group?: string } = {}) {
    return (opts.view ?? view) === "multiples" ? runPanels(opts.group ?? group) : runOverlay(opts.picks);
  }

  async function runOverlay(picks: TrendPicks = pickedRef.current) {
    const teams = picks.filter((t): t is string => t !== null);
    if (!teams.length || !stat) return;
    const ticket = runs.next();
    setBusy("Charting…");
    setError(null);
    setNote(null);
    setChart(null);
    setHover(null);
    const label = stats.find((s) => s.name === stat)?.label ?? stat;
    try {
      const { runQuery } = await import("@lib/platform/duckdb");
      // Ranks only from a column in the same row (wide files): `<stat>_rank`
      // or the source's map. The stat list holds every numeric column.
      const names = stats.map((s) => s.name);
      const rankCol = sport.format === "wide" ? rankColumn(stat, names, sport.ranks) : null;
      // The band is auxiliary: if its query fails the lines still chart.
      const league = await loadLeague(() => leagueRows(runQuery));
      if (!runs.isLatest(ticket)) return;
      if (league.failed) console.warn(`Trends: no league band (${league.failed})`);
      const byTeam =
        sport.format === "wide"
          ? await widePoints(runQuery, teams, rankCol, league.of)
          : await longPoints(runQuery, teams);
      if (!runs.isLatest(ticket)) return;
      // A team removed while this loaded stays removed; positions never
      // shift, so every other team's slot is still its own.
      const live = (t: string) => pickedRef.current.includes(t);
      const series = pickSlots(picks).flatMap(({ team, slot }) => {
        const points = byTeam.get(team);
        return live(team) && points?.length ? [{ team, slot, points }] : [];
      });
      const missing = teams.filter((t) => live(t) && !byTeam.has(t));
      const points = series.flatMap((s) => s.points);
      // Hoops teams read ESPN's display_value ("46.9"): the mean matches its precision.
      const meanDigits = sport.format === "long" ? displayDecimals(points.map((p) => p.display)) : undefined;
      setChart({ label, season: activeSeason, series, band: league.band, meanDigits });
      const listed = league.seasons;
      const noGroups = listed ? [...new Set(points.map((p) => p.x))].filter((x) => !listed.includes(x)).sort((a, b) => a - b) : [];
      if (missing.length) setNote({ label, missing });
      else if (noGroups.length) setNote({ noGroups });
    } catch (e) {
      if (runs.isLatest(ticket)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (runs.isLatest(ticket)) setBusy(null);
    }
  }

  useEffect(() => {
    if (!teamOptions.length || !stats.length) return;
    const armed = autoRun.current;
    autoRun.current = false;
    // Small multiples always load the season's group list (the picker needs
    // it); they chart too when the stat is in this file.
    if (view === "multiples") void run();
    else if (armed && picked.some((t) => t !== null && teamOptions.includes(t)) && stats.some((s) => s.name === stat)) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fires when the lists arrive
  }, [teamOptions, stats]);

  /** Switch between the overlay and the panels; each charts what it can. */
  function switchView(next: TrendsView["view"]) {
    if (next === view) return;
    setView(next);
    setNote(null);
    if (!teamOptions.length || !stats.length) return; // the lists' landing runs it
    if (next === "multiples" || (stat && picked.some((t) => t !== null))) void run({ view: next });
    else {
      runs.next();
      setBusy(null);
      setChart(null);
    }
  }

  /** Another group re-charts at once, like an Add. */
  function changeGroup(next: string) {
    setGroup(next);
    void run({ group: next });
  }

  /** A new stat abandons an in-flight chart; Chart it draws the new one. */
  function changeStat(next: string) {
    runs.next();
    setBusy(null);
    setStat(next);
  }

  /** A new season keeps the picks and re-charts them once its lists land. */
  function changeSeason(next: string) {
    runs.next();
    setBusy(null);
    setSeason(next);
    setTeamOptions([]);
    setStats([]);
    setNameOf(null);
    setLastWeek(Infinity);
    setChart(null);
    setPanels(null);
    setNote(null);
    autoRun.current = Boolean(stat) && (view === "multiples" || picked.some((t) => t !== null));
  }

  // Hover re-renders the page: group the (391-long) CFB summaries list once.
  const statSections = useMemo(
    () => (sport.groupStats ? statGroups(stats.map((s) => s.name)) : null),
    [sport, stats]
  );

  const series = chart?.series ?? [];
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  const xCount = new Set(xs).size;
  const latest = Math.max(...xs);
  // Kept to the lines now drawn: a removal can shorten them.
  const band = bandWithin(chart?.band ?? [], xs);
  const slotOf = new Map(pickSlots(picked).map((p) => [p.team, p.slot]));
  const more = panels ? capPanels(panels.group.teams).more : [];
  const groups = groupLists.get(groupsKey) ?? [];
  const population = sport.groups.d1Band ? "D-I" : "League";

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold tracking-tight">Trends</h1>
      </div>
      <p className="mb-6 font-inter text-sm text-muted-foreground">
        {weekly ? (
          <>
            {sport.label} week by week within one season ({seasons.length} seasons), up to {MAX_TRENDS_TEAMS}{" "}
            teams on one chart. Every numeric column is a stat.
          </>
        ) : (
          <>
            Team stat trends across every available season ({seasonAssets.length} season files), up to{" "}
            {MAX_TRENDS_TEAMS} teams on one chart. The first chart touches every file, so give it a few seconds.
          </>
        )}
      </p>

      <div role="group" aria-label="View" className="mb-3 inline-flex rounded-md border border-border bg-card p-0.5">
        {(
          [
            ["overlay", "Overlay"],
            ["multiples", "Small multiples"],
          ] as const
        ).map(([v, text]) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => switchView(v)}
            className={`rounded px-3 py-1 font-inter text-sm font-medium transition-colors ${
              view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {text}
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {TREND_SPORTS.map((s) => (
            <button
              key={s.key}
              onClick={() => {
                autoRun.current = false;
                runs.next();
                setBusy(null);
                setSportKey(s.key);
                setSeason("");
                setTeamOptions([]);
                setStats([]);
                setNameOf(null);
                setLastWeek(Infinity);
                setPicks([]);
                setPending("");
                setStat("");
                setChart(null);
                setPanels(null);
                setGroup(""); // another league's ids
                setNote(null);
              }}
              className={`rounded-full px-3 py-1 font-inter text-sm font-medium transition-colors ${
                s.key === sportKey
                  ? "bg-primary text-primary-foreground"
                  : "bg-primary/10 text-primary hover:bg-primary/20"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {weekly ? (
          <select
            aria-label="Season"
            value={activeSeason}
            onChange={(e) => changeSeason(e.target.value)}
            className="rounded-md border border-input bg-card px-3 py-1.5 font-inter text-sm"
          >
            {[...seasons].reverse().map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        ) : null}
        {view === "multiples" ? (
          <select
            aria-label={levelName}
            value={groups.some((g) => g.id === group) ? group : ""}
            onChange={(e) => changeGroup(e.target.value)}
            disabled={!groups.length}
            className="rounded-md border border-input bg-card px-3 py-1.5 font-inter text-sm"
          >
            {groups.some((g) => g.id === group) ? null : <option value="">{levelName}…</option>}
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        ) : null}
        <div className="flex gap-2">
          <select
            aria-label="Add a team"
            value={pending}
            onChange={(e) => setPending(e.target.value)}
            className="min-w-[16rem] rounded-md border border-input bg-card px-3 py-1.5 font-inter text-sm"
          >
            <option value="">
              Team… ({picked.filter(Boolean).length}/{MAX_TRENDS_TEAMS})
            </option>
            {teamOptions
              .filter((t) => !picked.includes(t))
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
          <Button variant="outline" onClick={addPending} disabled={busy !== null || !pending}>
            <Plus className="mr-1 h-4 w-4" /> Add
          </Button>
        </div>
        <select
          aria-label="Stat"
          value={stat}
          onChange={(e) => changeStat(e.target.value)}
          className="min-w-[14rem] rounded-md border border-input bg-card px-3 py-1.5 font-inter text-sm"
        >
          <option value="">Stat… ({stats.length})</option>
          {statSections
            ? statSections.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.stats.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              ))
            : stats.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.label}
                </option>
              ))}
        </select>
        <Button onClick={() => void run()} disabled={busy !== null || !stat || (view === "overlay" && !picked.length)}>
          <TrendingUp className="mr-1 h-4 w-4" /> {busy ?? "Chart it"}
        </Button>
      </div>

      {picked.length ? (
        <div data-testid="trends-picked" className="mb-3 flex flex-wrap gap-2">
          {pickSlots(picked).map(({ team: t }) => (
            <button
              key={t}
              onClick={() => dropTeam(t)}
              aria-label={`Remove ${t}`}
              className="flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 font-inter text-sm hover:bg-muted"
            >
              {t} <X className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          ))}
        </div>
      ) : null}

      <p data-testid="trends-note" role="status" className="mb-3 min-h-5 font-inter text-sm text-muted-foreground">
        {note ? noteText(note) : null}
      </p>

      {error ? (
        <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 font-mono text-xs text-destructive">
          {error}
        </div>
      ) : null}

      {view === "multiples" ? (
        panels ? (
          <div className="rounded-lg border border-border bg-card/70 p-4">
            <h3 data-testid="trends-chart-title" className="mb-1 font-barlow text-lg font-semibold">
              {panels.label} · {panels.group.name}{" "}
              {weekly ? `· ${panels.season}` : `(${panels.season} members)`}
            </h3>
            <p className="mb-2 font-inter text-xs text-muted-foreground">
              {weekly ? (
                <>
                  The {panels.group.teams.length} teams of the {panels.group.name} in {panels.season}, A–Z, on one y
                  scale.
                </>
              ) : (
                // Membership is one season's; the lines span every season, and
                // teams move (11 of the 18 MBB Big Ten members were in it in 2003).
                <>
                  The {panels.group.name}&apos;s {panels.group.teams.length} members as of {panels.season}, A–Z, over every
                  season on one y scale; before a move, a team&apos;s line is its old {levelName.toLowerCase()}&apos;s.
                </>
              )}{" "}
              Each title reads the team&apos;s latest value. Select a panel to add its team to the overlay.
            </p>
            <div data-testid="trends-multiples-legend" className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-inter text-sm">
              <span className="flex items-center gap-2">
                <svg viewBox="0 0 16 12" className="h-3 w-4 shrink-0" aria-hidden="true">
                  <line x1={1} x2={15} y1={6} y2={6} className="stroke-foreground" strokeWidth={2} />
                </svg>
                The panel&apos;s team (its overlay colour once added)
              </span>
              <span className="flex items-center gap-2">
                <ContextSwatch />
                The rest of the {panels.group.name}
              </span>
              {bandWithin(panels.band, panels.series.flatMap((s) => s.points.map((p) => p.x))).length ? (
                <span className="flex items-center gap-2">
                  <BandSwatch />
                  {population} mean ± 1 SD
                </span>
              ) : null}
            </div>
            <SmallMultiples panels={panels} slotOf={slotOf} onAdd={addToOverlay} weekLabel={weekLabel} />
            {more.length ? (
              <p data-testid="trends-more" className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 font-inter text-sm">
                <span className="text-muted-foreground">+{more.length} more:</span>
                {more.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-label={`Add ${t} to the overlay`}
                    onClick={() => addToOverlay(t)}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    {t}
                  </button>
                ))}
              </p>
            ) : null}
            {weekLabel ? <p className="mt-1 text-center font-inter text-xs text-muted-foreground">{weekLabel}</p> : null}
          </div>
        ) : null
      ) : chart && xCount > 1 ? (
        <div className="rounded-lg border border-border bg-card/70 p-4">
          <h3 data-testid="trends-chart-title" className="mb-2 font-barlow text-lg font-semibold">
            {chart.label}
            {chart.season ? ` · ${chart.season}` : null}
          </h3>
          <TrendsLegend
            series={series}
            band={band}
            population={population}
            meanDigits={chart.meanDigits}
            x={hover ?? latest}
            weekLabel={weekLabel}
          />
          <TrendChart
            series={series}
            band={band}
            label={chart.label}
            weekLabel={weekLabel}
            hover={hover}
            onHover={setHover}
          />
        </div>
      ) : chart && xCount === 1 ? (
        <p className="font-inter text-sm text-muted-foreground">
          Only one {xName} of data for that combination ({xText(weekLabel, latest)}):{" "}
          {series.map((s) => `${s.team} ${s.points[0].display}`).join(", ")}.
        </p>
      ) : null}
    </>
  );
}
