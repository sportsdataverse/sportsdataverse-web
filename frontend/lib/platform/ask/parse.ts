/**
 * Ask: a sports question → the Query page's URL state, by rules alone (spec D3, v1 has no LLM).
 *
 * "QBs with EPA/play over 0.2 in 2025, min 200 dropbacks" →
 * `schema=nfl&table=passing&position_group=QB&EPAplay__gt=0.2&season=2025&dropbacks__gte=200`.
 *
 * - Metrics come from the generated registry (metricRegistry.ts): its key, label, short and axis
 *   are the aliases, its format says a `%` value is stored 0–1, its polarity says what "best" and
 *   "better than" mean. A word the registry does not know is never mapped to a column.
 * - Every chip records the source characters it consumed. Words no rule consumed come back in
 *   `ignored` (filler like "with", "the" excepted), never silently dropped.
 * - With a catalog (`ctx.columns`), a filter on a column the table does not have is dropped and
 *   its words go back to `ignored`.
 * - College teams come from a generated list (college.ts) and filter on `team_id`. A name two teams share
 *   ("Miami", "Washington" with no league said) is never guessed.
 * - Filters are ANDed. Teams, positions or years joined by "or" or "and" are one filter holding a list ("Bills or
 *   Chiefs" is `pos_team__in=BUF,KC`). An "or" across columns, a negated threshold or list, "last 5 games" and the
 *   like can't be a filter: they go to `ignored` with the filters they touch. What the grammar covers and why
 *   is in docs/superpowers/specs/2026-12-30-ask-or-negation-time-scope.md.
 * - The state is read back through the page's own codec (parseQueryView / parseGridView), so the
 *   Ask box can never write a URL the page would not accept from a shared link.
 */
import { METRICS, type MetricEntry } from "../metricRegistry.ts";
import { COLLEGE_NAMES, isNeighbor, SPORT_OF, type CollegeName, type Sport } from "./college.ts";
import { seasonsAt } from "./season.ts";
import {
  gridViewParams,
  parseGridView,
  parseQueryView,
  queryViewParams,
  type GridView,
  type QueryView,
} from "../viewState.ts";

export type ChipKind = "league" | "table" | "team" | "metric" | "season" | "sort" | "limit" | "qualified";

export type Chip = {
  /** Unique within a result: the URL key the chip writes first. */
  id: string;
  kind: ChipKind;
  /** Shown muted before the value: "EPA/Play >". */
  label: string;
  /** Shown as the value: "0.2", "50%", "passing · QB". */
  display: string;
  /** Every URL pair the chip writes; the first is the one an edit changes. */
  params: [string, string][];
  /** The source characters it consumed; null when it came from the page or was implied. */
  span: [number, number] | null;
  /** Why a chip with no span is there ("this page", "from Chiefs"). */
  implied?: string;
  /** A `%` metric: values are stored 0–1 and shown as percents. */
  pct?: boolean;
};

export type AskState = { query: QueryView; grid: GridView };
export type AskResult = { state: AskState; chips: Chip[]; ignored: string[] };
export type AskContext = {
  /** The Data API's schemas (the page's league list); a league outside it is ignored. */
  schemas?: readonly string[];
  /** The view on screen: a question that names no league or position refines it. */
  base?: { schema: string; table: string };
  /** A table's columns when known; filters on a missing column are dropped. */
  columns?: (schema: string, table: string) => readonly string[] | undefined;
  /** The moment "this season" is read at; the clock when absent. */
  now?: Date;
};

// --- tokens ------------------------------------------------------------------------------------

type Num = { v: number; pct: boolean; plus: boolean; int: boolean };
type Tok = { raw: string; w: string; start: number; end: number; num?: Num; used: boolean };

// `49ers` and `3rd` are words; `-0.05`, `.2`, `50%` and `200+` are numbers; `2020-2024` is two years.
const TOKEN_RE = /\d+[a-z]+|(?<![\w.])-?(?:\d+(?:\.\d+)?|\.\d+)%?\+?|[a-z][a-z0-9']*|>=|<=|[<>/%+]/gi;
const NUM_RE = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(%?)(\+?)$/;

/** "José" as "Jose" and ’ as ', one character for one, so spans still index the question. */
const plain = (q: string) => q.replace(/[’ʻ]/g, "'").replace(/[\u00c0-\u024f]/g, (c) => c.normalize("NFD")[0]);

function tokenize(q: string): Tok[] {
  return [...plain(q).matchAll(TOKEN_RE)].map((m) => {
    const raw = m[0];
    const n = NUM_RE.exec(raw);
    const w = raw === "/" ? "per" : raw.toLowerCase().replace(/'s?$/, "");
    return {
      raw,
      w,
      start: m.index,
      end: m.index + raw.length,
      used: false,
      ...(n ? { num: { v: Number(n[1]), pct: n[2] === "%", plus: n[3] === "+", int: /^\d+$/.test(n[1]) } } : {}),
    };
  });
}

/** Words that carry no filter: consumed silently, never reported as ignored. */
const FILLER = new Set(
  ("a an the and with who whose that which what is are was were be had has have in on of for by to from " +
    "only all show me find list give get players player guys season seasons stats during between per % + / , than")
    .split(" ")
);
/** What may sit between a metric and its comparator ("EPA/play of at least 0.1"). */
const SKIP = new Set(["of", "is", "are", "was", "were", "a", "an"]);

/** Phrase match at `i` over unused tokens; returns the end index (exclusive) or -1. */
function matchAt(toks: Tok[], i: number, phrase: readonly string[]): number {
  if (i < 0 || i + phrase.length > toks.length) return -1;
  for (let k = 0; k < phrase.length; k++) if (toks[i + k].used || toks[i + k].w !== phrase[k]) return -1;
  return i + phrase.length;
}

/** The longest entry of `table` matching at `i`. */
function longest<T>(toks: Tok[], i: number, table: readonly (readonly [readonly string[], T])[]): { end: number; val: T } | null {
  let best: { end: number; val: T } | null = null;
  for (const [phrase, val] of table) {
    const end = matchAt(toks, i, phrase);
    if (end > 0 && (!best || end > best.end)) best = { end, val };
  }
  return best;
}

const words = (s: string) => s.split(" ");
const spanOf = (toks: Tok[], ids: number[]): [number, number] => [
  Math.min(...ids.map((i) => toks[i].start)),
  Math.max(...ids.map((i) => toks[i].end)),
];
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, k) => a + k);

// --- vocabularies --------------------------------------------------------------------------------

const LEAGUES: [string[], string][] = [
  [["nfl"], "nfl"],
  [["cfb"], "cfb"],
  [["ncaaf"], "cfb"],
  [["fbs"], "cfb"],
  [["ncaa"], "cfb"],
  [["college"], "cfb"],
  [["college", "football"], "cfb"],
];
const FOOTBALL = new Set(["nfl", "cfb"]);
/** Other sports' names. College basketball's count only on that sport's page; the rest are never understood, and
 *  either way a team beside one is not a football team. */
const mens = ["men", "mens"];
const womens = ["women", "womens"];
const HOOPS: [string[], string][] = [
  [["mbb"], "mbb"], [["ncaam"], "mbb"], [["wbb"], "wbb"], [["ncaaw"], "wbb"],
  ...([[mens, "mbb"], [womens, "wbb"], [[""], "mbb"], [[""], "wbb"]] as [string[], string][]).flatMap(([who, schema]) =>
    who.flatMap((m) =>
      ["", "ncaa", "college"].flatMap((c): [string[], string][] => [
        [[m, c, "basketball"].filter(Boolean), schema],
        [[c, m, "basketball"].filter(Boolean), schema],
      ])
    )
  ),
];
const OTHER_SPORTS: [string[], string][] = [
  ...HOOPS,
  ...["nba", "wnba", "mlb", "nhl", "pwhl", "mls", "nwsl", "baseball", "softball", "hockey", "soccer", "lacrosse", "volleyball"].flatMap(
    (w): [string[], string][] => [[[w], ""], [["college", w], ""], [["ncaa", w], ""]]
  ),
];

/** Position words → the player table (and `position_group`, where the word names one). */
type Pos = { table: string; group: string | null };
const POS = (table: string, group: string | null, ...phrases: string[]): [string[], Pos][] =>
  phrases.map((p) => [words(p), { table, group }]);
const POSITIONS: [string[], Pos][] = [
  ...POS("passing", "QB", "qb", "qbs", "quarterback", "quarterbacks"),
  ...POS("passing", null, "passer", "passers", "passing"),
  ...POS("rushing", "RB", "rb", "rbs", "running back", "running backs", "halfback", "halfbacks"),
  ...POS("rushing", null, "rusher", "rushers", "rushing", "ball carriers"),
  ...POS("receiving", "WR", "wr", "wrs", "wide receiver", "wide receivers", "wideout", "wideouts"),
  ...POS("receiving", "TE", "te", "tes", "tight end", "tight ends"),
  ...POS("receiving", null, "receiver", "receivers", "receiving", "pass catchers"),
];

/** NFL `pos_team` abbreviations as nfl.passing/rushing/receiving carry them (2025 release). */
const NFL_TEAMS: [string, string][] = [
  ["ARI", "Arizona Cardinals"], ["ATL", "Atlanta Falcons"], ["BAL", "Baltimore Ravens"], ["BUF", "Buffalo Bills"],
  ["CAR", "Carolina Panthers"], ["CHI", "Chicago Bears"], ["CIN", "Cincinnati Bengals"], ["CLE", "Cleveland Browns"],
  ["DAL", "Dallas Cowboys"], ["DEN", "Denver Broncos"], ["DET", "Detroit Lions"], ["GB", "Green Bay Packers"],
  ["HOU", "Houston Texans"], ["IND", "Indianapolis Colts"], ["JAX", "Jacksonville Jaguars"], ["KC", "Kansas City Chiefs"],
  ["LA", "Los Angeles Rams"], ["LAC", "Los Angeles Chargers"], ["LV", "Las Vegas Raiders"], ["MIA", "Miami Dolphins"],
  ["MIN", "Minnesota Vikings"], ["NE", "New England Patriots"], ["NO", "New Orleans Saints"], ["NYG", "New York Giants"],
  ["NYJ", "New York Jets"], ["PHI", "Philadelphia Eagles"], ["PIT", "Pittsburgh Steelers"], ["SEA", "Seattle Seahawks"],
  ["SF", "San Francisco 49ers"], ["TB", "Tampa Bay Buccaneers"], ["TEN", "Tennessee Titans"], ["WAS", "Washington Commanders"],
];
const NICKNAMES: Record<string, string> = { niners: "SF", bucs: "TB", pats: "NE", jags: "JAX" };
/** A nickname or full name names an NFL team outright; a city only once the league is NFL (Miami, Houston and
 *  Cincinnati are college teams too); Los Angeles and New York are two teams each, so never alone. */
const TEAM_NAMES: [string[], string][] = [
  ...NFL_TEAMS.flatMap(([abbr, name]): [string[], string][] => [
    [words(name.toLowerCase()), abbr],
    [[name.split(" ").at(-1)!.toLowerCase()], abbr],
  ]),
  ...Object.entries(NICKNAMES).map(([n, abbr]): [string[], string] => [[n], abbr]),
];
const TEAM_CITIES: [string[], string][] = NFL_TEAMS.map(([abbr, name]) => [words(name.toLowerCase()).slice(0, -1), abbr]);
const SHARED_CITY = (city: string[]) => TEAM_CITIES.filter(([c]) => c.join(" ") === city.join(" ")).length > 1;

const QUALIFIED: [string[], true][] = [[["qualified"], true], [["qualifiers"], true], [["qualifying"], true]];

/** Registry aliases: key, label, short and axis, lowercased, `/` read as "per", `%` and "(…)" dropped. Earlier
 *  sources win a clash (a key beats another metric's axis); a clash between equals maps to neither. */
function aliasWords(s: string): string[] {
  return s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\//g, " per ").split(/[^a-z0-9]+/).filter(Boolean);
}
function buildAliases(metrics: Record<string, MetricEntry>): [string[], string][] {
  const best = new Map<string, { key: string | null; prio: number }>();
  for (const m of Object.values(metrics)) {
    [m.key.replace(/_/g, " "), m.label, m.short, m.axis].forEach((text, prio) => {
      const w = aliasWords(text).join(" ");
      if (!w) return;
      const had = best.get(w);
      if (!had || prio < had.prio) best.set(w, { key: m.key, prio });
      else if (prio === had.prio && had.key !== m.key) had.key = null;
    });
  }
  return [...best].flatMap(([w, { key }]) => (key ? [[words(w), key] as [string[], string]] : []));
}
const ALIASES = buildAliases(METRICS);
/** Sample words the registry spells otherwise: a carry is a rushing table's `plays`
 *  (gridQualifier's QUALIFIER_VOLUME), a reception is `comp`, and yards per attempt is a passing table's `yardsplay`:
 *  the nfl_passing and espn_cfb_passing releases divide yards by attempts there, sacks left out (`yardsdropback` has them). */
const SAMPLE_ALIASES: [string[], { key: string; table?: string }][] = [
  [["carries"], { key: "plays", table: "rushing" }],
  [["rushes"], { key: "plays", table: "rushing" }],
  [["receptions"], { key: "comp" }],
  [["ypa"], { key: "yardsplay", table: "passing" }],
  [["yards", "per", "attempt"], { key: "yardsplay", table: "passing" }],
  [["yards", "per", "pass", "attempt"], { key: "yardsplay", table: "passing" }],
];

// --- comparators -----------------------------------------------------------------------------------

type Op = "" | "__ne" | "__gt" | "__gte" | "__lt" | "__lte" | "__in";
type Cmp = Op | "better" | "worse";
/** `prefix`: the number usually leads its metric ("min 200 dropbacks"), else it follows one ("EPA over 0.2"). */
const CMPS: [string[], { op: Cmp; prefix: boolean }][] = (
  [
    ["at least", "__gte", true], ["no less than", "__gte", true], ["no fewer than", "__gte", true],
    ["minimum of", "__gte", true], ["minimum", "__gte", true], ["min", "__gte", true], [">=", "__gte", false],
    ["greater than", "__gt", false], ["more than", "__gt", false], ["over", "__gt", false], ["above", "__gt", false], [">", "__gt", false],
    ["at most", "__lte", true], ["no more than", "__lte", true], ["maximum of", "__lte", true], ["maximum", "__lte", true],
    ["max", "__lte", true], ["<=", "__lte", false],
    ["less than", "__lt", false], ["fewer than", "__lt", false], ["under", "__lt", false], ["below", "__lt", false], ["<", "__lt", false],
    ["better than", "better", false], ["worse than", "worse", false],
  ] as const
).map(([p, op, prefix]) => [words(p), { op, prefix }]);
const POSTFIX: [string[], Op][] = [
  [["or", "more"], "__gte"], [["or", "higher"], "__gte"], [["or", "better"], "__gte"],
  [["or", "less"], "__lte"], [["or", "fewer"], "__lte"], [["or", "lower"], "__lte"],
];
const OP_SYMBOL: Record<Op, string> = { "": "=", __ne: "≠", __gt: ">", __gte: "≥", __lt: "<", __lte: "≤", __in: "one of" };

// --- or, not, time ------------------------------------------------------------------------------

const NEGATORS: [string[], true][] = (
  ["not", "but not", "not including", "not counting", "except", "except for", "excluding", "exclude", "other than", "without", "non", "never", "no",
    "everyone but", "everybody but", "anyone but", "anybody but", "all but", "neither", "nor",
    "isn't", "aren't", "don't", "doesn't", "didn't", "wasn't", "weren't"] as const
).map((p) => [words(p), true]);
const COLLEGE_IN_NAME = COLLEGE_NAMES.filter(([p]) => p.length > 1 && p.includes("college"));
const NCAA_IDS = /^(ncaa_|rapm_within_team$)/;
const OPPONENT = new Set(["vs", "versus", "against", "facing"]);
/** What a "not" reads through to the filter it denies ("did not play for the Chiefs"); one about starting denies the
 *  team but not the season ("did not start in 2022" is still about 2022). */
const PLAYED = new Set("play plays played playing".split(" "));
const STARTED = new Set("start starts started starting".split(" "));
/** "2024 or later", "2020 and earlier". */
const LATER = new Set(["later", "after", "newer", "since"]);
const EARLIER = new Set(["earlier", "before", "older", "prior"]);
/** The words after which "2024 or before" is still only about the year; "2024 or before the playoffs" is not. */
const NEW_PHRASE = new Set("with who whose that which on for by in from".split(" "));
/** Everyday words beside a school that are not half of a player's name: "at Houston", "Washington since 2020". */
const NOT_A_NAME = new Set(
  ("at since after before until through later earlier newer older prior but either neither nor everyone anyone did does do how many where when why " +
    "compare led leads leading lead leaders find list give good great football team teams game games year years week weeks home away").split(" ")
);
/** Small words that don't end one side of an "or". */
const LINK = new Set([...SKIP, "and", "or", "the", "only", "all"]);
const NUMBER_WORDS = new Set("couple few several two three four five six seven eight nine ten".split(" "));
const TIME_UNITS = new Set("day days week weeks game games month months season seasons year years start starts".split(" "));
const MONTHS = new Set(
  "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec".split(" ")
);
const RELATIVE: [string[], "current" | "last"][] = [
  [["this", "season"], "current"], [["current", "season"], "current"],
  [["last", "season"], "last"], [["previous", "season"], "last"],
];

type SortWord = "best" | "worst" | "desc" | "asc";
const SORTS: [string[], { dir: SortWord; by: boolean; limit: boolean }][] = (
  [
    ["top", "best", false, true], ["best", "best", false, false], ["leaders", "best", false, false], ["leading", "best", false, false],
    ["bottom", "worst", false, true], ["worst", "worst", false, false],
    ["highest", "desc", false, false], ["most", "desc", false, false], ["lowest", "asc", false, false], ["fewest", "asc", false, false],
    ["sorted by", "best", true, false], ["ranked by", "best", true, false], ["ordered by", "best", true, false],
    ["sort by", "best", true, false], ["rank by", "best", true, false], ["order by", "best", true, false],
  ] as const
).map(([p, dir, by, limit]) => [words(p), { dir, by, limit }]);

// --- the parser ------------------------------------------------------------------------------------

/** A chip while parsing: the tokens it holds and what the catalog check needs. */
type Draft = { chip: Chip; toks: number[]; column?: string; onlyTable?: string; schema?: string };
type Mention = { key: string; from: number; to: number; onlyTable?: string; bound: boolean };

const metricOf = (key: string) => METRICS[key];
const isPct = (m: MetricEntry) => m.format === "pct1";
const fmt = (v: number) => String(Number(v.toFixed(6)));
const showValue = (v: number, pct: boolean) => (pct ? `${fmt(v * 100)}%` : fmt(v));

/** A number as a metric stores it: a `%` metric is 0–1, so "50%" and a bare 50 are 0.5 (a bare 0.5 stays).
 *  A `%` on any other metric, or a share above 100%, is not a value. */
function metricValue(m: MetricEntry, n: Num): number | null {
  if (!isPct(m)) return n.pct ? null : n.v;
  const v = n.pct || Math.abs(n.v) > 1 ? n.v / 100 : n.v;
  return Math.abs(v) > 1 ? null : v;
}

function metricChip(key: string, op: Op, v: number): Chip {
  const m = metricOf(key);
  return {
    id: `${key}${op}`,
    kind: "metric",
    label: `${m.label} ${OP_SYMBOL[op]}`,
    display: showValue(v, isPct(m)),
    params: [[`${key}${op}`, fmt(v)]],
    span: null,
    ...(isPct(m) ? { pct: true } : {}),
  };
}

const LEAGUE_NAME = (s: string) => s.toUpperCase();

export function parseAsk(question: string, ctx: AskContext = {}): AskResult {
  const toks = tokenize(question.slice(0, 500));
  // an empty list means the Data API did not answer: no league is known to be missing
  const known = (s: string) => !ctx.schemas?.length || ctx.schemas.includes(s);
  const drafts: Draft[] = [];
  const repeats: Draft[] = []; // a second team, table, season… : not a filter, but "or" and "and" need to know of it
  const take = (ids: number[]) => ids.forEach((i) => (toks[i].used = true));
  const add = (chip: Chip, ids: number[], extra: Partial<Draft> = {}): boolean => {
    // a second "2024", another team or a repeated filter stays ignored
    if (drafts.some((d) => d.chip.id === chip.id || (chip.kind === "team" && d.chip.kind === "team"))) {
      repeats.push({ chip, toks: ids, ...extra });
      return false;
    }
    take(ids);
    drafts.push({ chip: { ...chip, span: ids.length ? spanOf(toks, ids) : chip.span }, toks: ids, ...extra });
    return true;
  };
  // words no rule may use, reported whole: "last 5+ games" is not `games ≥ 5`
  const refused = new Set<number>();
  const refuse = (ids: number[]) => {
    take(ids);
    ids.forEach((i) => refused.add(i));
  };
  const withdraw = (d: Draft) => {
    const at = drafts.indexOf(d);
    if (at < 0) return;
    drafts.splice(at, 1);
    d.toks.forEach((i) => (toks[i].used = false));
    if (d.chip.kind === "sort") drafts.filter((x) => x.chip.kind === "limit").forEach(withdraw);
  };
  /** Nothing but space or a hyphen between two tokens. */
  const beside = (i: number, j: number) => !!toks[i] && !!toks[j] && /^[\s-]*$/.test(question.slice(toks[i].end, toks[j].start));
  /** A negator starting at `i`. "Whether or not", "yes or no", "why not" and "not only" deny nothing, nor does a "no" or
   *  "not" a sentence ends on: "No.1", "No: Chiefs QBs", "Chiefs or not, 2024". */
  const negatorAt = (i: number) => {
    const hit = longest(toks, i, NEGATORS);
    if (!hit) return null;
    const { w } = toks[i];
    const prev = [toks[i - 2]?.w, toks[i - 1]?.w].join(" ");
    const idiom =
      (w === "not" && (prev === "whether or" || toks[i - 1]?.w === "why" || ["only", "just"].includes(toks[i + 1]?.w))) ||
      (w === "no" && ["yes or", "yes per"].includes(prev)); // "/" reads as "per"
    const after = question.slice(toks[hit.end - 1].end);
    return idiom || (["no", "not"].includes(w) && hit.end === i + 1 ? /^\s*[.,:;!?]/ : /^\s*[.!?]/).test(after) ? null : hit;
  };
  const scan = <T>(table: readonly (readonly [readonly string[], T])[], f: (val: T, ids: number[]) => void) => {
    for (let i = 0; i < toks.length; i++) {
      const hit = longest(toks, i, table);
      if (!hit) continue;
      f(hit.val, range(i, hit.end));
      i = hit.end - 1;
    }
  };

  // 0. dates and stretches of games: the tables are one row a season, so none of these is a filter
  const isMonth = (t?: Tok) => !!t && MONTHS.has(t.w) && (t.w !== "may" || t.raw === "May") && (t.w !== "mar" || t.raw === "Mar");
  for (const m of question.matchAll(/\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g)) {
    refuse(toks.flatMap((t, i) => (t.start >= m.index && t.end <= m.index + m[0].length ? [i] : [])));
  }
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].used) continue;
    let j = i;
    if (["last", "past", "previous", "recent", "first", "final", "next"].includes(toks[i].w)) {
      j = i + 1;
      if (toks[j]?.num || NUMBER_WORDS.has(toks[j]?.w ?? "")) {
        j++;
        if (toks[j]?.w === "or" && ["more", "so", "fewer"].includes(toks[j + 1]?.w)) j += 2;
        while (["of", "nfl", "home", "road", "away"].includes(toks[j]?.w)) j++;
        if (TIME_UNITS.has(toks[j]?.w ?? "")) refuse(range(i, ++j));
        else j = i;
      } else if (TIME_UNITS.has(toks[j]?.w ?? "") && toks[j].w !== "season") refuse(range(i, ++j));
      else j = i;
    } else if ((toks[i].w === "this" || toks[i].w === "current") && TIME_UNITS.has(toks[i + 1]?.w ?? "") && toks[i + 1].w !== "season") {
      refuse(range(i, (j = i + 2)));
    } else if (toks[i].w === "week" || toks[i].w === "weeks") {
      j = i + 1;
      while (toks[j]?.num && !/^(19|20)\d\d$/.test(toks[j].raw)) j++;
      refuse(range(i, j));
    } else if (isMonth(toks[i])) {
      j = i + 1;
      if (toks[j] && (toks[j].num ? toks[j].num!.v <= 31 : /^\d+(st|nd|rd|th)$/.test(toks[j].w))) j++;
      if (toks[j]?.num && /^(19|20)\d\d$/.test(toks[j].raw)) j++;
      refuse(range(i, j));
    }
    if (j > i) i = j - 1;
  }

  // 1. league, position, qualified
  let league: string | null = null;
  let otherSport = false;
  // the "college" of "Boston College" is the school's, not the league
  const inName = (i: number) =>
    toks[i].w === "college" && COLLEGE_IN_NAME.some(([p]) => matchAt(toks, i - p.indexOf("college"), p) > 0);
  scan(OTHER_SPORTS, (_, ids) => {
    const said = ids.map((i) => toks[i].w).join(" ");
    const here = HOOPS.find(([p, schema]) => p.join(" ") === said && schema === ctx.base?.schema);
    if (here && league === null) {
      league = here[1];
      add({ id: "schema", kind: "league", label: "League", display: LEAGUE_NAME(league), params: [["schema", league]], span: null }, ids);
    } else {
      otherSport = true;
      refuse(ids);
    }
  });
  scan(LEAGUES, (val, ids) => {
    if (league !== null || !known(val) || (ids.length === 1 && inName(ids[0]))) return;
    league = val;
    add({ id: "schema", kind: "league", label: "League", display: LEAGUE_NAME(val), params: [["schema", val]], span: null }, ids);
  });
  scan(POSITIONS, ({ table, group }, ids) => {
    const params: [string, string][] = [["table", table]];
    if (group) params.push(["position_group", group]);
    add({ id: "table", kind: "table", label: "Table", display: group ? `${table} · ${group}` : table, params, span: null }, ids);
  });
  scan(QUALIFIED, (_, ids) => {
    add({ id: "grid.q", kind: "qualified", label: "", display: "Qualified only", params: [["grid.q", "1"]], span: null }, ids);
  });

  // 2. teams. An NFL nickname, full name or upper-case abbreviation implies the NFL; a city needs it said.
  // A college name counts when college is said or on screen; else only one no pro team shares, capitalised, in a
  // football question. The longest name wins, so "Louisville Cardinals" is not Arizona nor "Kansas City" Kansas.
  const page = ctx.base?.schema;
  const football = drafts.some((d) => d.chip.kind === "table") || !page || FOOTBALL.has(page);
  const said: string | null = league;
  const here = said ?? (otherSport || (page && page !== "cfb" && drafts.some((d) => d.chip.kind === "table")) ? null : page ?? null);
  const collegeSchema = here && here in SPORT_OF ? here : null;
  const sport: Sport | null = collegeSchema ? SPORT_OF[collegeSchema] : said === null && !otherSport && football ? "c" : null;
  const nfl = (abbr: string, ids: number[]) =>
    add({ id: "pos_team", kind: "team", label: "Team", display: abbr, params: [["pos_team", abbr]], span: null }, ids, { column: "pos_team", schema: "nfl" });
  const nflOpen = said === "nfl" || (said === null && !otherSport);
  const oneSchool = (name: CollegeName, i: number, end: number) => {
    if (!sport || !name.sports.includes(sport) || !known(collegeSchema ?? "cfb")) return false;
    // "NFL QBs from Alabama" can mean where they played or grew up, and no column says either
    const from = !collegeSchema && page !== undefined && toks[i - 1]?.w === "from";
    // "players named Marshall" is about a player on any page
    if (name.how !== "full" && ["named", "called"].includes(toks[i - 1]?.w)) return false;
    if (!collegeSchema && name.how !== "full" && (name.shared || name.surname || from || !/^[A-Z]/.test(toks[i].raw))) return false;
    // "Lakers" with a college basketball page open is the NBA team, not Mercyhurst
    if (name.how === "nickname" && name.shared && said === null && sport !== "c") return false;
    if (name.how === "full") return true;
    const apart = (j: number, k: number) => {
      const t = toks[j < i ? j : k];
      // "Alabama A&M", and "Jerry Rice" or "Rice Smith": a word nothing else reads, written as a name
      return !t || t.used || !beside(j, k) || !(isNeighbor(t.w) || /^\s*A\s?&\s?M\b/i.test(question.slice(t.start)) || (end - i === 1 && isName(j < i ? j : k, j < i, name.surname && /^[a-z]/.test(toks[i].raw))));
    };
    return apart(i - 1, i) && apart(end - 1, end);
  };
  /** Whether the word beside a school can be the rest of a player's name. Initials come first ("DJ Rice"). A question all
   *  in capitals shows no names, and "parker washington" is one only beside a school that is a surname (`lower`). */
  const capitals = !/[a-z]/.test(question);
  const isName = (i: number, before: boolean, lower: boolean) => {
    const { raw, w } = toks[i];
    const shape = before || capitals ? /^[A-Z][A-Za-z']*$/ : /^[A-Z][a-z']+$/;
    return (
      (shape.test(raw) || (lower && /^[a-z][a-z']*$/.test(raw))) &&
      ![FILLER, LINK, OPPONENT, NOT_A_NAME].some((words) => words.has(w)) &&
      ![ALIASES, SAMPLE_ALIASES, CMPS, SORTS, RELATIVE, NEGATORS].some((table) => longest<unknown>(toks, i, table))
    );
  };
  for (let i = 0; i < toks.length; i++) {
    const pro = nflOpen ? longest(toks, i, said === "nfl" ? [...TEAM_NAMES, ...TEAM_CITIES] : TEAM_NAMES) : null;
    // with the NFL said a longer school name still keeps "Arizona State" from being Arizona
    const college = sport || pro ? longest(toks, i, COLLEGE_NAMES.filter(([, n]) => n.how !== "nickname" || (sport && n.sports.includes(sport)))) : null;
    if (college && (!pro || college.end > pro.end)) {
      if (oneSchool(college.val, i, college.end)) {
        const { id, school } = college.val;
        add({ id: "team_id", kind: "team", label: "Team", display: school, params: [["team_id", id]], span: null }, range(i, college.end), { column: "team_id", schema: collegeSchema ?? "cfb" });
      } else if (nflOpen && college.val.how === "school" && beside(college.end - 1, college.end)) {
        // "Florida Panthers" is a hockey team, not Florida and not Carolina
        const next = longest(toks, college.end, TEAM_NAMES);
        if (next && !college.val.shared) college.end = next.end;
      }
      i = college.end - 1;
    } else if (pro) {
      const ids = range(i, pro.end);
      if (!SHARED_CITY(ids.map((k) => toks[k].w))) nfl(pro.val, ids);
      i = pro.end - 1;
    }
  }
  if (nflOpen) {
    toks.forEach((t, i) => {
      if (t.used || !/^[A-Z]{2,3}$/.test(t.raw) || !NFL_TEAMS.some(([a]) => a === t.raw)) return;
      // MIN and NO also open comparators: "MIN 200 dropbacks", "NO more than 10 games" are thresholds, "MIN QBs" is Minnesota
      const cmp = longest(toks, i, CMPS);
      if (cmp && toks[cmp.end]?.num) return;
      nfl(t.raw, [i]);
    });
  }

  // 3. metric mentions, longest alias first
  const mentions: Mention[] = [];
  for (let i = 0; i < toks.length; i++) {
    const reg = longest(toks, i, ALIASES);
    const sample = longest(toks, i, SAMPLE_ALIASES);
    const hit = sample && (!reg || sample.end > reg.end) ? { end: sample.end, ...sample.val } : reg ? { end: reg.end, key: reg.val } : null;
    if (!hit) continue;
    const to = toks[hit.end]?.raw === "%" ? hit.end + 1 : hit.end; // "catch % at least 70": the % is the name's
    mentions.push({ key: hit.key, from: i, to, onlyTable: "table" in hit ? hit.table : undefined, bound: false });
    i = to - 1;
  }
  const mentionAt = (i: number) => mentions.find((m) => m.from === i);

  // 4. thresholds: comparator + number, or number + "+" / "or more", bound to the metric beside it
  const nextIdx = (i: number) => {
    while (i < toks.length && SKIP.has(toks[i].w) && !toks[i].used) i++;
    return i;
  };
  const prevMention = (i: number) => {
    let j = i - 1;
    while (j >= 0 && SKIP.has(toks[j].w) && !toks[j].used) j--;
    return mentions.find((m) => m.to === j + 1 && !m.bound);
  };
  /** "or more" after a number or its metric; "or more than 10 games" is a second condition. */
  const postfixAt = (i: number) => {
    const hit = longest(toks, i, POSTFIX);
    return hit && toks[hit.end]?.w !== "than" ? hit : null;
  };
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].used) continue;
    const cmp = longest(toks, i, CMPS);
    const at = cmp ? cmp.end : i;
    const n = toks[at];
    // "300 dropbacks or more"
    const named = mentionAt(nextIdx(at + 1));
    const tail = named && postfixAt(named.to);
    if (!n?.num || n.used || (!cmp && !n.num.plus && !postfixAt(at + 1) && !tail)) continue;
    const ids = range(i, at + 1);
    let num = { ...n.num };
    let end = at + 1;
    if (toks[end]?.raw === "%" && !toks[end].used) {
      num = { ...num, pct: true };
      ids.push(end++);
    }
    if (toks[end]?.raw === "+" && !toks[end].used) {
      num = { ...num, plus: true };
      ids.push(end++);
    }
    let op: Cmp | null = cmp ? cmp.val.op : num.plus ? "__gte" : (tail?.val ?? null);
    let prefix = cmp ? cmp.val.prefix : true;
    const post = !cmp ? postfixAt(end) : null;
    if (post) {
      op = post.val;
      ids.push(...range(end, post.end));
      end = post.end;
      prefix = true;
    }
    if (op === null) continue;
    const before = prevMention(i);
    const afterM = mentionAt(nextIdx(end));
    const after = afterM && !afterM.bound ? afterM : undefined;
    const target = prefix ? (after ?? before) : (before ?? after);
    // "14 dropbacks per game" is a rate the registry does not spell: binding it to the total would be wrong
    if (!target || (toks[target.to]?.w === "per" && toks[target.to + 1] && !toks[target.to + 1].used)) continue;
    const m = metricOf(target.key);
    const v = metricValue(m, num);
    if (v === null) continue;
    const realOp: Op = op === "better" ? (m.polarity === "higher" ? "__gt" : "__lt") : op === "worse" ? (m.polarity === "higher" ? "__lt" : "__gt") : op;
    // "300+ dropbacks or more" says it twice
    const again = postfixAt(target.to);
    const said = again && again.val.slice(0, 4) === realOp.slice(0, 4) ? again.end : target.to;
    if (add(metricChip(target.key, realOp, v), [...ids, ...range(target.from, said)], { column: target.key, onlyTable: target.onlyTable })) {
      target.bound = true;
      i = end - 1;
    }
  }

  // 5. sort (and "top N"): "best/top … by <metric>", "most <metric>"
  for (let i = 0; i < toks.length && !drafts.some((d) => d.chip.kind === "sort"); i++) {
    const s = longest(toks, i, SORTS);
    if (!s) continue;
    const ids = range(i, s.end);
    let j = s.end;
    let limit: number | null = null;
    const limitIdx = j;
    const n = toks[j]?.num;
    if (s.val.limit && n && n.int && !n.pct && !n.plus && n.v >= 1 && n.v <= 1000 && !toks[j].used) {
      limit = n.v;
      j++;
    }
    let target: Mention | undefined = mentionAt(j);
    if (!target && !s.val.by) {
      for (let k = j; k < toks.length - 1 && !target; k++) {
        if (!toks[k].used && (toks[k].w === "by" || toks[k].w === "in")) {
          target = mentionAt(k + 1);
          if (target) ids.push(k);
        }
      }
    }
    if (!target) continue;
    const m = metricOf(target.key);
    const desc = s.val.dir === "desc" || (s.val.dir === "best" && m.polarity === "higher") || (s.val.dir === "worst" && m.polarity === "lower");
    const how = s.val.dir === "best" ? "best first" : s.val.dir === "worst" ? "worst first" : desc ? "highest first" : "lowest first";
    // a metric already filtered on keeps its tokens with the filter; the sort only claims the sort words
    const own = target.bound ? ids : [...ids, ...range(target.from, target.to)];
    const sorted = add(
      { id: "order", kind: "sort", label: "Sort", display: `${m.label}, ${how}`, params: [["order", `${desc ? "-" : ""}${target.key}`]], span: null },
      own,
      { column: target.key, onlyTable: target.onlyTable }
    );
    if (!sorted) continue;
    target.bound = true;
    if (limit !== null) add({ id: "limit", kind: "limit", label: "Top", display: String(limit), params: [["limit", String(limit)]], span: null }, [limitIdx], { column: target.key, onlyTable: target.onlyTable });
  }

  // 6. seasons: "2025", "since 2020", "2020-2024", "from 2019 to 2021", "last season"; a year right before a metric is not one
  const isYear = (t?: Tok) => !!t && !t.used && !!t.num && /^(19|20)\d\d$/.test(t.raw);
  const season = (op: Op, ids: number[], year: string) =>
    add({ id: `season${op}`, kind: "season", label: op ? `Season ${OP_SYMBOL[op]}` : "Season", display: year.replaceAll(",", ", "), params: [[`season${op}`, year]], span: null }, ids);
  const SINCE: Record<string, Op> = { since: "__gte", after: "__gt", before: "__lt", until: "__lte", through: "__lte", thru: "__lte" };
  const prevOp = (i: number): Op => (toks[i - 1] && !toks[i - 1].used && SINCE[toks[i - 1].w]) || "";
  const seasonSchema = league ?? drafts.find((d) => d.chip.kind === "team")?.schema ?? ctx.base?.schema ?? "";
  const seasonsNow = seasonsAt(seasonSchema, ctx.now ?? new Date());
  const relatives: { which: "current" | "last"; op: Op; toks: number[] }[] = [];
  scan(RELATIVE, (which, ids) => {
    const year = seasonsNow?.[which];
    const op = prevOp(ids[0]);
    const all = op ? [ids[0] - 1, ...ids] : ids;
    relatives.push({ which, op, toks: all });
    if (!year || !season(op, all, String(year))) refuse(ids);
  });
  /** "or later" after the year at `i`, when the phrase ends there: not "or later than week 10", "and later games"
   *  or "and before Mahomes". Another year ("2018 or since 2022") makes it two spans, which filters can't say. */
  const openEnd = (i: number): { op: Op; end: number } | null => {
    if (!["or", "and"].includes(toks[i + 1]?.w) || !toks[i + 2] || toks[i + 2].used) return null;
    const { w } = toks[i + 2];
    const end = i + 3;
    if (Object.hasOwn(SINCE, w) && isYear(toks[end])) return { op: "", end: end + 1 };
    const op: Op = LATER.has(w) ? "__gte" : EARLIER.has(w) ? "__lte" : "";
    const next = toks[end];
    const ends =
      !next || /[,;:.?!()]/.test(question.slice(toks[end - 1].end, next.start)) || NEW_PHRASE.has(next.w) || (next.used && !refused.has(end)) ||
      (!!mentionAt(end) && next.w !== "games") || !!negatorAt(end) || (!Object.hasOwn(SINCE, w) && FILLER.has(next.w) && !["than", "to"].includes(next.w));
    return op && ends ? { op, end } : null;
  };
  const lists: { years: string[]; ids: number[] }[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (!isYear(toks[i]) || mentionAt(nextIdx(i + 1))) continue;
    const gap = question.slice(toks[i].end, toks[i + 1]?.start ?? toks[i].end);
    const between = toks[i + 1]?.w === "and" && ["between", "from"].includes(toks[i - 1]?.w);
    const joiner = between || (toks[i + 1] && ["to", "through", "thru"].includes(toks[i + 1].w)) ? i + 1 : -1;
    const second = joiner > 0 ? i + 2 : /^\s*[-–]\s*$/.test(gap) ? i + 1 : -1;
    // "2022, 2023 and 2024" or "2024 or 2025": a range when no year is skipped, else a list
    const years = second > 0 && isYear(toks[second]) ? [i, second] : [i];
    const span = years.length > 1;
    for (let k = i; !span; ) {
      const next = ["and", "or"].includes(toks[k + 1]?.w) || toks[k + 1]?.raw === "/" ? k + 2 : k + 1;
      if (!isYear(toks[next]) || mentionAt(nextIdx(next + 1)) || (next === k + 1 && !/^\s*[,&]\s*$/.test(question.slice(toks[k].end, toks[next].start)))) break;
      years.push((k = next));
    }
    const last = years[years.length - 1];
    const op = span ? "" : prevOp(i);
    const from = op ? i - 1 : i;
    const open = openEnd(last);
    const ys = years.map((k) => Number(toks[k].raw));
    if (!span) ys.sort((x, y) => x - y);
    let end = open ? open.end : last + 1;
    // "2020 and before 2023" is two spans; "since 2018 and before 2022" is one
    const apart = open && !open.op && !op;
    const skips = !span && ys.some((y, n) => n > 0 && y !== ys[n - 1] + 1);
    if (apart || (years.length > 1 && (op || (skips && open)))) refuse(range(from, end));
    else if (skips) lists.push({ years: [...new Set(ys)].map(String), ids: range(from, end) });
    // "2024 or later", "since 2020 or later", "2023-2024 or later"
    else if (open?.op && (!op || op.slice(0, 4) === open.op.slice(0, 4)))
      season(op || open.op, range(from, end), String(open.op === "__gte" ? Math.min(...ys) : Math.max(...ys)));
    else {
      end = last + 1;
      if (years.length > 1) {
        season("__gte", range(i, last), String(ys[0]));
        season("__lte", [last], String(ys[ys.length - 1]));
      } else season(op, range(from, end), String(ys[0]));
    }
    i = end - 1;
  }

  // "2022 or 2025": a list, unless another season is asked for too, since every filter must hold
  for (const { years, ids } of lists) {
    if (lists.length > 1 || relatives.length || drafts.some((d) => d.chip.kind === "season")) refuse(ids);
    else season(years.length > 1 ? "__in" : "", ids, years.join(","));
  }

  // "last season or this season", "2023 and last season": one of the two alone is half a condition, so neither holds.
  // "since 2020 and before last season" is one span.
  const times = [
    ...relatives,
    ...lists.filter(({ ids }) => refused.has(ids[0])).map(({ ids }) => ({ op: "", toks: ids })),
    ...[...drafts, ...repeats].filter((d) => d.chip.kind === "season").map((d) => ({ op: d.chip.id.slice("season".length), toks: d.toks })),
  ].sort((a, b) => a.toks[0] - b.toks[0]);
  times.forEach((a, n) => {
    const b = times.slice(n + 1).find((t) => t.toks[0] > a.toks[a.toks.length - 1]);
    if (!b || !relatives.some((x) => [a, b].some((t) => t.toks[0] === x.toks[0])) || (a.op && b.op && a.op.slice(0, 4) !== b.op.slice(0, 4))) return;
    const [from, to] = [a.toks[a.toks.length - 1], b.toks[0]];
    const gap = range(from + 1, to);
    const linked = gap.length ? gap.every((i) => ["and", "or", "to", "through", "thru", "per"].includes(toks[i].w)) : /^\s*[,/&–-]\s*$/.test(question.slice(toks[from].end, toks[to].start));
    if (!linked) return;
    drafts.filter((d) => d.chip.kind === "season").forEach(withdraw);
    refuse(range(a.toks[0], b.toks[b.toks.length - 1] + 1));
  });

  // 6b. "or", "and" between teams or positions, and "not". Teams of one league, or positions of one table, become a
  // list. Every filter must hold, so any other filter one of these words changes is dropped and its words are reported.
  const filterAt = (i: number) => drafts.find((d) => d.toks.includes(i));
  const stops = (i: number) => !toks[i] || (!toks[i].used && !refused.has(i) && FILLER.has(toks[i].w) && !LINK.has(toks[i].w));
  const punct = (i: number, j: number) => /[,;.?!()]/.test(question.slice(toks[i].end, toks[j].start));
  const JOINS = new Set(["and", "or", "nor"]);
  const same = (a: Draft, b: Draft) => String(a.chip.params) === String(b.chip.params);
  /** One chip for "Bills, Chiefs or Jets": the last pair of each holds the value, and what comes before it (a position's
   *  table) must agree. */
  const listChip = (all: Draft[]): Chip | null => {
    const parts = all.map((d) => ({ head: d.chip.params.slice(0, -1), last: d.chip.params[d.chip.params.length - 1], d }));
    const [{ head, last, d }] = parts;
    // a whole table ("receivers or defenses") is no value of a column, and no two leagues share a team column
    if (last[0] === "table" || parts.some((p) => String(p.head) !== String(head) || p.last[0] !== last[0] || p.d.schema !== d.schema)) return null;
    const values = [...new Set(parts.map((p) => p.last[1]))];
    const names = [...new Set(parts.map((p) => p.d.chip.display.split(" · ").pop()!))];
    const pre = d.chip.kind === "table" ? `${head[0][1]} · ` : "";
    return { ...d.chip, id: d.chip.kind === "table" ? "table" : `${last[0]}__in`, display: pre + names.join(" or "), params: [...head, [`${last[0]}__in`, values.join(",")]], span: null };
  };
  for (const kind of ["team", "table"] as const) {
    const all = [...drafts, ...repeats].filter((d) => d.chip.kind === kind).sort((a, b) => a.toks[0] - b.toks[0]);
    let listed = all.length > 1; // every one joined to the next, with nothing between that a list can't say
    const clash = all.flatMap((d, n) => {
      const next = all[n + 1];
      if (!next) return [];
      const [from, to] = [d.toks[d.toks.length - 1], next.toks[0]];
      const gap = range(from + 1, to);
      const joined = /^\s*[,/&]\s*$/.test(question.slice(toks[from].end, toks[to].start));
      // "the Chiefs or who are on the Bills", "on Alabama and not on Georgia": nothing but small words
      const small = gap.some((i) => JOINS.has(toks[i].w)) && gap.every((i) => !toks[i].used && (FILLER.has(toks[i].w) || JOINS.has(toks[i].w) || toks[i].w === "not"));
      if (!(joined || small) || gap.some((i) => ["not", "nor"].includes(toks[i].w))) listed = false;
      if (same(d, next)) return [];
      if (!joined && !small && gap.some((i) => stops(i) || OPPONENT.has(toks[i].w))) return [];
      return joined || gap.some((i) => JOINS.has(toks[i].w)) ? [d, next] : [];
    });
    if (!clash.length) continue;
    drafts.filter((d) => d.chip.kind === kind).forEach(withdraw);
    const chip = listed ? listChip(all) : null;
    if (chip) {
      const ids = range(all[0].toks[0], all[all.length - 1].toks[all[all.length - 1].toks.length - 1] + 1);
      add(chip, ids, { column: all[0].column, schema: all[0].schema, onlyTable: all[0].onlyTable });
      continue;
    }
    // "WRs and not TEs" are both in the receiving table: the table stays, the position can't
    const table = clash[0].chip.params[0][1];
    const first = clash[0].toks[0];
    const denied = [1, 2].some((n) => negatorAt(first - n)?.end === first);
    if (kind === "table" && !denied && clash.every((d) => d.chip.params[0][1] === table)) {
      const implied = `from ${question.slice(toks[first].start, spanOf(toks, clash[clash.length - 1].toks)[1])}`;
      drafts.push({ chip: { id: "table", kind, label: "Table", display: table, params: [["table", table]], span: null, implied }, toks: [] });
    }
  }
  toks.forEach((t, i) => {
    if (t.w !== "or" || t.used) return;
    // a comma right before the "or" doesn't end its left side: "10+ games, or 200+ dropbacks"
    const comma = !!toks[i - 1] && /^\s*,\s*$/.test(question.slice(toks[i - 1].end, t.start));
    const apart = (k: number, step: 1 | -1) => (step === 1 ? punct(k - 1, k) : punct(k, k + 1) && !(comma && k === i - 1));
    /** The word beside this "or", past small ones: "the Chiefs or in 2024", "or with 200 dropbacks". */
    const beyond = (step: 1 | -1) => {
      let k = i + step;
      while (toks[k] && !toks[k].used && FILLER.has(toks[k].w) && toks[k].w !== "and") k += step;
      return k;
    };
    const side = (step: 1 | -1) => {
      const found = new Set<Draft>();
      let counts = false; // a number or a metric no filter holds: "200 dropbacks"
      for (let k = beyond(step); !stops(k); k += step) {
        if (apart(k, step)) break;
        const d = filterAt(k);
        if (d) found.add(d);
        else if (toks[k].num || mentions.some((m) => k >= m.from && k < m.to)) counts = true;
      }
      return { found: [...found], counts };
    };
    const [left, right] = [side(-1), side(1)];
    const [near, far] = [filterAt(beyond(-1)), filterAt(beyond(1))];
    if (!left.found.length || !right.found.length) {
      // "at least 10 games or 200 dropbacks": half of an "or" alone would leave out rows the question asks for
      if (near && right.counts) withdraw(near);
      if (far && left.counts) withdraw(far);
      return;
    }
    // "home or away 2024", "Chiefs or better QBs": an "or" between other words changes no filter
    const shared = left.found.filter((d) => right.found.some((e) => e.chip.kind === d.chip.kind)).map((d) => d.chip.kind);
    if (shared.length && (near || far)) [...left.found, ...right.found].filter((d) => shared.includes(d.chip.kind)).forEach(withdraw);
    else if (near && far) [near, far].forEach(withdraw);
  });
  for (let i = 0; i < toks.length; i++) {
    const not = negatorAt(i);
    const opponent = !not && !toks[i].used && OPPONENT.has(toks[i].w);
    if (!not && !opponent) continue;
    let k = not ? not.end : i + 1;
    while (toks[k] && !toks[k].used && FILLER.has(toks[k].w) && toks[k].w !== "and") k++;
    const d = filterAt(k);
    const plainTeam = d?.chip.kind === "team";
    // "neither … nor" denies two things and one filter holds one value, so what each half names is only dropped
    if (not && !["neither", "nor"].includes(toks[i].w) && d && d.toks[0] === k && ((plainTeam && !d.chip.id.endsWith("__in")) || d.chip.id === "season")) {
      const [[key, value]] = d.chip.params;
      d.chip = { ...d.chip, id: `${key}__ne`, label: `${d.chip.label} ≠`, params: [[`${key}__ne`, value]] };
      d.toks = [...range(i, not.end), ...d.toks];
      take(d.toks);
    } else if (opponent) {
      if (plainTeam) withdraw(d);
    } else {
      // "not over 5 games", "not QBs", "not playing for the Chiefs": what it denies is the next filter, unless another
      // word comes first ("no drops in 2023", "No. 1 RBs", "no-huddle QBs"): then it denies that word, which is reported
      let teamOnly = false;
      for (let n = k; toks[n] && (n === k || !punct(n - 1, n)) && !["and", "or", "but"].includes(toks[n].w); n++) {
        const next = filterAt(n);
        teamOnly ||= STARTED.has(toks[n].w);
        if (!next && !toks[n].used && (FILLER.has(toks[n].w) || PLAYED.has(toks[n].w) || STARTED.has(toks[n].w))) continue;
        if (!next || (teamOnly && next.chip.kind !== "team")) break;
        const last = next.toks[next.toks.length - 1];
        withdraw(next);
        // the other end of "not between 2020 and 2022"
        const pair = next.chip.kind === "season" ? filterAt(last + 1) : undefined;
        if (pair?.chip.kind === "season") withdraw(pair);
        break;
      }
    }
    i = k - 1 > i ? k - 1 : i;
  }

  // 7. schema and table: said, implied by a team, or the page's; then the catalog check
  // a team that was dropped no longer says which league "this season" is in
  const finalSchema = league ?? drafts.find((d) => d.chip.kind === "team")?.schema ?? ctx.base?.schema ?? "";
  if (finalSchema !== seasonSchema) {
    const now = seasonsAt(finalSchema, ctx.now ?? new Date());
    for (const { which, toks: ids } of relatives) {
      const d = filterAt(ids[ids.length - 1]);
      if (d?.chip.kind !== "season") continue;
      const year = now?.[which];
      if (year) d.chip = { ...d.chip, display: String(year), params: [[d.chip.params[0][0], String(year)]] };
      else {
        withdraw(d);
        refuse(ids);
      }
    }
  }
  const has = (kind: ChipKind) => drafts.some((d) => d.chip.kind === kind);
  if (drafts.length) {
    const team = drafts.find((d) => d.chip.kind === "team");
    if (!has("league")) {
      const schema = team ? team.schema : ctx.base?.schema;
      if (schema && known(schema)) {
        const implied = team ? `from ${question.slice(...team.chip.span!)}` : "this page";
        drafts.unshift({ chip: { id: "schema", kind: "league", label: "League", display: LEAGUE_NAME(schema), params: [["schema", schema]], span: null, implied }, toks: [] });
      }
    }
    if (!has("table") && ctx.base?.table) {
      const t = ctx.base.table;
      drafts.splice(1, 0, { chip: { id: "table", kind: "table", label: "Table", display: t, params: [["table", t]], span: null, implied: "this page" }, toks: [] });
    }
  }
  const schema = drafts.find((d) => d.chip.kind === "league")?.chip.params[0][1] ?? "";
  const tableDraft = drafts.find((d) => d.chip.kind === "table");
  const table = tableDraft?.chip.params[0][1] ?? "";
  const cols = schema && table ? ctx.columns?.(schema, table) : undefined;
  if (cols && tableDraft && !cols.includes("position_group")) {
    tableDraft.chip = { ...tableDraft.chip, display: table, params: tableDraft.chip.params.slice(0, 1) };
  }
  // a sort or limit carries its metric's column, so it goes when that column is missing
  const kept = drafts.filter((d) => {
    // the stats.ncaa.org tables number teams the NCAA's way, not ESPN's
    const ok = !(d.chip.params[0]?.[0].startsWith("team_id") && NCAA_IDS.test(table)) && (!d.onlyTable || d.onlyTable === table) && (!cols || !d.column || cols.includes(d.column));
    if (!ok) d.toks.forEach((i) => (toks[i].used = false));
    return ok;
  });
  const chips = kept.map((d) => d.chip);

  // 8. what is left: runs of unused, meaningful words (a filler word ends a run; a stray `/` or `%` does not)
  const ignored: string[] = [];
  let run: Tok[] = [];
  const keep = new Set([...refused].map((i) => toks[i]));
  const flush = () => {
    while (run.length && FILLER.has(run[run.length - 1].w) && !keep.has(run[run.length - 1])) run.pop();
    if (run.length) ignored.push(question.slice(run[0].start, run[run.length - 1].end));
    run = [];
  };
  for (const t of toks) {
    const symbol = !/[a-z0-9]/i.test(t.raw);
    if (keep.has(t)) run.push(t);
    else if (!t.used && !FILLER.has(t.w)) run.push(t);
    else if (!t.used && symbol && run.length) run.push(t);
    else flush();
  }
  flush();

  return { state: stateOf(chips, ctx.schemas), chips, ignored };
}

/** The page's URL state for a set of chips, read back through the page's own codec. */
export function stateOf(chips: Chip[], schemas?: readonly string[]): AskState {
  const sp = new URLSearchParams();
  for (const c of chips) for (const [k, v] of c.params) sp.append(k, v);
  const schema = sp.get("schema") ?? "";
  return { query: parseQueryView(sp, schemas?.length ? [...schemas] : [schema]), grid: parseGridView(sp) };
}

/** The Query page link for a state: the query's keys, then the grid's. */
export function askHref(state: AskState): string {
  const p = queryViewParams(state.query);
  gridViewParams(state.grid, p);
  return `/platform/query?${p}`;
}

/** A chip with its value edited: a number for a metric ("55%" on a % metric), a year, a row limit; null if invalid. */
export function editChip(chip: Chip, text: string): Chip | null {
  const t = text.trim();
  const [[key]] = chip.params;
  if (chip.kind === "metric") {
    const n = NUM_RE.exec(t);
    if (!n || n[3]) return null;
    const m = metricOf(key.split("__")[0]);
    const v = m ? metricValue(m, { v: Number(n[1]), pct: n[2] === "%", plus: false, int: false }) : null;
    return v === null ? null : { ...chip, display: showValue(v, isPct(m)), params: [[key, fmt(v)]] };
  }
  if (chip.kind === "season" && key.endsWith("__in")) {
    const years = t.split(/[\s,]+/).filter(Boolean);
    return years.length && years.every((y) => /^(19|20)\d\d$/.test(y)) ? { ...chip, display: years.join(", "), params: [[key, years.join(",")]] } : null;
  }
  if (chip.kind === "season") return /^(19|20)\d\d$/.test(t) ? { ...chip, display: t, params: [[key, t]] } : null;
  if (chip.kind === "limit") {
    const v = Number(t);
    return Number.isInteger(v) && v >= 1 && v <= 10_000 ? { ...chip, display: t, params: [[key, t]] } : null;
  }
  return null;
}

export const EDITABLE: readonly ChipKind[] = ["metric", "season", "limit"];
