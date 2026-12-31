import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLLEGE_NAMES, SPORT_OF } from '../lib/platform/ask/college.ts';
import { editChip, askHref, parseAsk, type AskContext } from '../lib/platform/ask/parse.ts';
import { seasonsAt } from '../lib/platform/ask/season.ts';

const SCHEMAS = ['cfb', 'nfl', 'nba', 'mbb', 'wbb'];
const BASE: Record<string, { schema: string; table: string }> = {
  nfl: { schema: 'nfl', table: 'passing' },
  cfb: { schema: 'cfb', table: 'passing' },
  mbb: { schema: 'mbb', table: 'player_box' },
  wbb: { schema: 'wbb', table: 'player_box' },
  nba: { schema: 'nba', table: 'player_box' },
};
const NOW = new Date('2026-12-30T17:00:00Z');
const ask = (page: string, question: string, more: Partial<AskContext> = {}) => parseAsk(question, { schemas: SCHEMAS, base: BASE[page], now: NOW, ...more });
/** The URL a question writes, without the row limit every one of them carries. */
const url = (page: string, question: string, more: Partial<AskContext> = {}) =>
  askHref(ask(page, question, more).state).replace('/platform/query?', '').replace('&limit=100', '');

const QB = 'table=passing&position_group=QB';
const NFL = `schema=nfl&${QB}`;
const CFB = `schema=cfb&${QB}`;

// A question that places nothing writes `schema=cfb&table=`, the empty state; the box shows it as not understood.
// [the page asked on, the question, the URL, words left over]
const check = (rows: [string, string, string, string[]][]) =>
  rows.forEach(([page, question, want, ignored]) =>
    test(`ask on ${page}: ${question}`, () => {
      assert.equal(url(page, question), want);
      assert.deepEqual(ask(page, question).ignored, ignored);
    })
  );

// --- college teams: `team_id` is ESPN's id -----------------------------------------------------------

check([
  // a school no pro team shares names a college team on any football page
  ['nfl', 'Alabama QBs', `${CFB}&team_id=333`, []],
  ['nfl', 'Ohio State QBs with EPA/play over 0.2 in 2025', `${CFB}&team_id=194&EPAplay__gt=0.2&season=2025`, []],
  ['nfl', 'top 10 QBs by EPA/play for Texas Tech since 2021', `${CFB}&team_id=2641&season__gte=2021&order=-EPAplay&limit=10`, []],
  ['nfl', 'San José State QBs', `${CFB}&team_id=23`, []],
  ["nfl", "Hawai'i QBs", `${CFB}&team_id=62`, []],
  // the longest name wins
  ['nfl', 'Georgia QBs', `${CFB}&team_id=61`, []],
  ['nfl', 'Georgia Tech QBs', `${CFB}&team_id=59`, []],
  ['nfl', 'Georgia Southern QBs', `${CFB}&team_id=290`, []],
  ['nfl', 'Georgia State QBs', `${CFB}&team_id=2247`, []],
  ['nfl', 'South Carolina QBs', `${CFB}&team_id=2579`, []],
  ['nfl', 'Boston College Eagles QBs', `${CFB}&team_id=103`, []], // the "college" is the school's, not the league's
  ['nfl', 'Kansas City Chiefs QBs', `${NFL}&pos_team=KC`, []],
  // Miami is two college teams and a pro one: only a fuller name settles it
  ['nfl', 'Miami Hurricanes QBs', `${CFB}&team_id=2390`, []],
  ['nfl', 'Miami (OH) QBs', `${CFB}&team_id=193`, []],
  ['cfb', 'Miami Ohio QBs', `${CFB}&team_id=193`, []],
  ['nfl', 'Miami QBs', NFL, ['Miami']],
  ['cfb', 'Miami QBs', CFB, ['Miami']],
  ['nfl', 'cfb Miami QBs', CFB, ['Miami']],
  // a name a pro team shares, in any league, needs college said or on screen
  ['nfl', 'Washington QBs', NFL, ['Washington']],
  ['cfb', 'Washington QBs', `${CFB}&team_id=264`, []],
  ['nfl', 'cfb Washington QBs', `${CFB}&team_id=264`, []],
  ['nfl', 'NFL Washington QBs', `${NFL}&pos_team=WAS`, []],
  ['nfl', 'Washington Huskies QBs', `${CFB}&team_id=264`, []],
  ['nfl', 'Indiana QBs', NFL, ['Indiana']],
  ['nfl', 'college QBs at Indiana', `${CFB}&team_id=84`, ['at']],
  ['nfl', 'Memphis QBs', NFL, ['Memphis']],
  ['cfb', 'Memphis QBs', `${CFB}&team_id=235`, []],
  // nicknames shared with a pro team stay the pro team's, unless the school is there or college is said
  ['nfl', 'Cardinals QBs', `${NFL}&pos_team=ARI`, []],
  ['nfl', 'Louisville Cardinals QBs', `${CFB}&team_id=97`, []],
  ['nfl', 'Lions QBs', `${NFL}&pos_team=DET`, []],
  ['nfl', 'Nittany Lions QBs', `${CFB}&team_id=213`, []],
  ['nfl', 'cfb Cardinals QBs', CFB, ['Cardinals']],
  ['cfb', 'Tigers QBs', CFB, ['Tigers']], // Auburn, Clemson, LSU, Memphis, Missouri
  ['nfl', 'LSU Tigers QBs in 2019', `${CFB}&team_id=99&season=2019`, []],
  // USC the school; South Carolina goes by its name
  ['nfl', 'USC QBs', `${CFB}&team_id=30`, []],

  // must not match: another school, another sport's team, a surname, a state, an NFL player's college
  ['nfl', 'Michigan Tech QBs', NFL, ['Michigan Tech']],
  ['nfl', 'Kansas Chiefs QBs', NFL, ['Kansas Chiefs']],
  ['nfl', 'NFL QBs from Arizona State', NFL, ['Arizona State']],
  ['nfl', 'QBs from Alabama', NFL, ['Alabama']],
  ['nfl', 'Jerry Rice receiving', 'schema=nfl&table=receiving', ['Jerry Rice']],
  ['nfl', 'Marshall Faulk rushing', 'schema=nfl&table=rushing', ['Marshall Faulk']],
  ['nfl', 'QBs who played in the state of Washington', NFL, ['played', 'state', 'Washington']],
  ['nfl', 'QBs in army games', NFL, ['army games']],
  ['nfl', 'college basketball Duke QBs', NFL, ['college basketball Duke']],
  // two teams are not one filter
  ['nfl', 'Ohio State vs Michigan QBs', `${CFB}&team_id=194`, ['vs Michigan']],

  // basketball pages: the page says which sport, and its own ids apply
  ['mbb', 'Kansas 2025', 'schema=mbb&table=player_box&team_id=2305&season=2025', []],
  ['mbb', 'Memphis', 'schema=mbb&table=player_box&team_id=235', []],
  ['mbb', 'Miami', 'schema=cfb&table=', ['Miami']],
  ['wbb', 'UConn last season', 'schema=wbb&table=player_box&team_id=41&season=2026', []],
  ['wbb', 'South Carolina', 'schema=wbb&table=player_box&team_id=2579', []],
  ['nba', 'Duke', 'schema=cfb&table=', ['Duke']], // no pro basketball team, and the question names no sport
]);

test('one college name is one team in a sport, and a clash is left out of the list', () => {
  const teams = new Map<string, Set<string>>();
  for (const [words, { id, sports }] of COLLEGE_NAMES) {
    for (const sport of sports) {
      const at = `${sport} ${words.join(' ')}`;
      teams.set(at, (teams.get(at) ?? new Set()).add(id));
    }
  }
  assert.deepEqual([...teams].filter(([, ids]) => ids.size > 1), []);
  for (const sport of Object.values(SPORT_OF)) assert.ok(!teams.has(`${sport} miami`), sport);
  // FBS football, and Division I on each side of basketball
  const count = (sport: string) => new Set(COLLEGE_NAMES.filter(([, n]) => n.sports.includes(sport)).map(([, n]) => n.id)).size;
  assert.deepEqual(['c', 'm', 'w'].map(count), [140, 366, 364]);
});

test('every school on the list is read back as itself on its own sport’s page', () => {
  for (const [schema, sport] of Object.entries(SPORT_OF)) {
    for (const [words, name] of COLLEGE_NAMES) {
      if (!name.sports.includes(sport)) continue;
      const got = ask(schema, `${words.join(' ')} 2025`).state.query.filters.find((f) => f.column === 'team_id')?.value;
      // a nickname a pro team shares ("Cardinals", "Lakers") may stay the pro team's or go unread, but is never another school's
      assert.ok(got === name.id || (got === undefined && name.how === 'nickname' && name.shared), `${schema} ${words.join(' ')}: ${got}`);
    }
  }
});

check([
  // a school that is also a common last name in the NFL needs a college word, a college page or its nickname
  ['nfl', 'Rice receiving 2024', 'schema=nfl&table=receiving&season=2024', ['Rice']],
  ['nfl', 'Marshall receiving 2012', 'schema=nfl&table=receiving&season=2012', ['Marshall']],
  ['nfl', 'WRs named Rice', 'schema=nfl&table=receiving&position_group=WR', ['named Rice']],
  ['nfl', 'WRs named Alabama', 'schema=nfl&table=receiving&position_group=WR', ['named Alabama']],
  ['nfl', 'college Rice QBs', `${CFB}&team_id=242`, []],
  ['nfl', 'Rice Owls QBs', `${CFB}&team_id=242`, []],
  ['cfb', 'Rice receiving 2024', 'schema=cfb&table=receiving&team_id=242&season=2024', []],
  ['nfl', 'cfb Marshall RBs', 'schema=cfb&table=rushing&position_group=RB&team_id=276', []],
  // a pro team's nickname names no school on the basketball pages without the school or a college word
  ['mbb', 'Lakers 2025', 'schema=mbb&table=player_box&season=2025', ['Lakers']],
  ['mbb', 'Warriors 2025', 'schema=mbb&table=player_box&season=2025', ['Warriors']],
  ['wbb', 'Warriors 2025', 'schema=wbb&table=player_box&season=2025', ['Warriors']],
  ['mbb', 'Blazers 2025', 'schema=mbb&table=player_box&season=2025', ['Blazers']],
  ['mbb', 'Mercyhurst Lakers 2025', 'schema=mbb&table=player_box&team_id=2385&season=2025', []],
  ['mbb', 'college basketball Cavaliers 2025', 'schema=mbb&table=player_box&team_id=258&season=2025', []],
]);

test('a table numbered by stats.ncaa.org never takes an ESPN team id', () => {
  const r = parseAsk('Duke 2025', { schemas: SCHEMAS, base: { schema: 'mbb', table: 'ncaa_player_box' }, now: NOW });
  assert.ok(r.chips.every((c) => c.kind !== 'team'));
  assert.deepEqual(r.ignored, ['Duke']);
});

// --- or, not, time ------------------------------------------------------------------------------------

check([
  // "or" inside one filter, or over years with none skipped
  ['nfl', 'QBs with 200 or more dropbacks', `${NFL}&dropbacks__gte=200`, []],
  ['nfl', 'QBs in 2024 or 2025', `${NFL}&season__gte=2024&season__lte=2025`, []],
  ['nfl', 'QBs in 2022, 2023 and 2024', `${NFL}&season__gte=2022&season__lte=2024`, []],
  // the rest of "or": both sides go, none is picked
  ['nfl', 'QBs in 2022 or 2025', `${NFL}&season__in=2022%2C2025`, []],
  ['nfl', 'Bills or Chiefs QBs', `${NFL}&pos_team__in=BUF%2CKC`, []],
  ['nfl', 'Bills, Chiefs, or Jets QBs 2024', `${NFL}&season=2024&pos_team__in=BUF%2CKC%2CNYJ`, []],
  ['nfl', 'QBs in 2019, 2021 or 2024', `${NFL}&season__in=2019%2C2021%2C2024`, []],
  // a list is one column's: two leagues, two tables or a second season filter are not one
  ['nfl', 'Chiefs or Alabama QBs', NFL, ['Chiefs or Alabama']],
  ['nfl', 'Chiefs QBs or Bills QBs', NFL, ['Chiefs', 'or Bills QBs']],
  ['nfl', 'QBs in 2022 or 2025 or last season', NFL, ['2022 or 2025 or last season']],
  ['nfl', 'QBs since 2020 or 2022', NFL, ['since 2020 or 2022']],
  // no filter says "none of these"
  ['nfl', 'QBs not on the Bills or Chiefs', NFL, ['not', 'Bills or Chiefs']],
  ['nfl', 'QBs except the Bills or Chiefs', NFL, ['except', 'Bills or Chiefs']],
  ['nfl', 'QBs against the Bills or Chiefs', NFL, ['against', 'Bills or Chiefs']],
  ['nfl', 'QBs not in 2020 or 2022', NFL, ['not', '2020 or 2022']],
  ['nfl', 'Bills and Chiefs QBs', `${NFL}&pos_team__in=BUF%2CKC`, []],
  ['nfl', 'QBs with EPA/play over 0.2 or success rate over 50%', NFL, ['EPA/play over 0.2 or success rate over 50%']],
  ['nfl', 'QBs with at least 10 games or 200 dropbacks', NFL, ['at least 10 games or 200 dropbacks']],
  // "and" between thresholds is what every filter already does
  ['nfl', 'QBs with 200+ dropbacks and EPA/play over 0.1', `${NFL}&dropbacks__gte=200&EPAplay__gt=0.1`, []],

  // "not" a team or a season is a filter
  ['nfl', 'QBs not on the Chiefs', `${NFL}&pos_team__ne=KC`, []],
  ['nfl', 'QBs except the Bills in 2025', `${NFL}&pos_team__ne=BUF&season=2025`, []],
  ['nfl', 'QBs excluding 2020', `${NFL}&season__ne=2020`, []],
  ['cfb', 'QBs other than Alabama', `${CFB}&team_id__ne=333`, []],
  // "not" anything else drops what it denies
  ['nfl', 'QBs not over 10 games', NFL, ['not over 10 games']],
  ['nfl', "QBs who aren't qualified", NFL, ["aren't qualified"]],
  ['nfl', 'QBs not in 2020 or 2021', NFL, ['not', '2020 or 2021']],
  ['nfl', 'QBs not between 2020 and 2022', NFL, ['not', '2020', '2022']],
  ['nfl', 'QBs with no more than 10 games', `${NFL}&games__lte=10`, []], // a comparator, not a negation
  // both positions are in one table: the table stays, the position can't
  ['nfl', 'WRs and TEs with 80+ receptions 2024', 'schema=nfl&table=receiving&comp__gte=80&season=2024&position_group__in=WR%2CTE', []],
  ['nfl', 'WR or TE with 80+ receptions 2024', 'schema=nfl&table=receiving&comp__gte=80&season=2024&position_group__in=WR%2CTE', []],
  ['nfl', 'not WRs or TEs 2024', 'schema=nfl&table=passing&season=2024', ['not WRs or TEs']],
  ['nfl', 'WRs, TEs and RBs 2024', 'schema=nfl&table=passing&season=2024', ['WRs, TEs', 'RBs']],
  ['nfl', 'Bills/Chiefs QBs', `${NFL}&pos_team__in=BUF%2CKC`, []],
  ['nfl', 'QBs 2024/2025', `${NFL}&season__gte=2024&season__lte=2025`, []],
  // "or" with a word no filter holds changes nothing; with a number or a metric it is half of a condition
  ['nfl', 'Chiefs QBs home or away 2024', `${NFL}&pos_team=KC&season=2024`, ['home or away']],
  ['nfl', 'QBs EPA/play over 0.1 home or away 2024', `${NFL}&EPAplay__gt=0.1&season=2024`, ['home or away']],
  ['nfl', 'QBs or kickers 2024', `${NFL}&season=2024`, ['or kickers']],
  ['nfl', 'kickers or QBs 2024', `${NFL}&season=2024`, ['kickers or']],
  ['nfl', 'QBs with 10+ games home or away 200+ dropbacks', `${NFL}&games__gte=10&dropbacks__gte=200`, ['home or away']],
  ['nfl', 'QBs on the Chiefs or in 2024', NFL, ['Chiefs or', '2024']],
  ['nfl', 'QBs with 10+ games or with 200 dropbacks', NFL, ['10+ games or', '200 dropbacks']],
  ['nfl', 'QBs with 10+ games, or 200+ dropbacks', NFL, ['10+ games, or 200+ dropbacks']],
  ['nfl', 'QBs on the Chiefs or so, in 2024', `${NFL}&pos_team=KC&season=2024`, ['or so']],
  ['nfl', 'Chiefs QBs home or away against the Bills 2024', `${NFL}&pos_team=KC&season=2024`, ['home or away against', 'Bills']],
  ['nfl', 'QBs who are on the Chiefs or who are on the Bills', `${NFL}&pos_team__in=KC%2CBUF`, []],
  ['nfl', 'Chiefs QBs with or without 200+ dropbacks', `${NFL}&pos_team=KC`, ['or without 200+ dropbacks']],
  ['nfl', 'QBs, Chiefs or 2024', NFL, ['Chiefs or 2024']],
  ['nfl', 'QBs with 10 games or 200 dropbacks or more', NFL, ['10 games or 200 dropbacks or more']],
  // a threshold after the metric's name
  ['nfl', 'QBs with 300+ dropbacks or more', `${NFL}&dropbacks__gte=300`, []],
  ['nfl', 'QBs with 300 dropbacks or more', `${NFL}&dropbacks__gte=300`, []],
  ['nfl', 'QBs with 300 dropbacks or fewer', `${NFL}&dropbacks__lte=300`, []],
  ['nfl', 'QBs with over 300 dropbacks or fewer', `${NFL}&dropbacks__gt=300`, ['or fewer']],
  // a season with an open end
  ['nfl', 'Chiefs QBs 2024 or later', `${NFL}&pos_team=KC&season__gte=2024`, []],
  ['nfl', 'Chiefs QBs 2024 or earlier', `${NFL}&pos_team=KC&season__lte=2024`, []],
  ['nfl', 'QBs 2024 or before', `${NFL}&season__lte=2024`, []],
  ['nfl', 'QBs since 2020 or later', `${NFL}&season__gte=2020`, []],
  ['nfl', 'QBs before 2020 or later', `${NFL}&season__lt=2020`, ['or later']],
  ['nfl', 'QBs not 2020 or later', NFL, ['not 2020 or later']],

  // "No. 1", "no-huddle" and "whether or not" deny nothing
  ['nfl', 'No. 1 RBs with 200+ carries', 'schema=nfl&table=rushing&position_group=RB&plays__gte=200', ['No. 1']],
  ['nfl', 'No. 1 QBs by EPA/play', NFL, ['No. 1', 'EPA/play']],
  ['nfl', 'No.1 RBs 2023', 'schema=nfl&table=rushing&position_group=RB&season=2023', ['No']],
  ['nfl', 'no-huddle QBs 2024', `${NFL}&season=2024`, ['no-huddle']],
  ['nfl', 'no 49ers QBs 2024', `${NFL}&pos_team__ne=SF&season=2024`, []],
  ['nfl', 'whether or not QBs 2024', `${NFL}&season=2024`, ['whether or not']],
  ['nfl', 'no 2020 QBs', `${NFL}&season__ne=2020`, []],
  // a denied word Ask doesn't know is reported, and the filters after it stay
  ['nfl', 'Chiefs WRs with no drops in 2023', 'schema=nfl&table=receiving&position_group=WR&pos_team=KC&season=2023', ['no drops']],
  ['nfl', 'RBs with no fumbles 2024', 'schema=nfl&table=rushing&position_group=RB&season=2024', ['no fumbles']],
  ['nfl', 'QBs never sacked 2024', `${NFL}&season=2024`, ['never sacked']],
  ['nfl', 'QBs not including playoffs 2024', `${NFL}&season=2024`, ['not including playoffs']],
  ['nfl', 'QBs not including 2020', `${NFL}&season__ne=2020`, []],
  // playing or starting for a team is about the team
  ['nfl', 'QBs who did not play for the Chiefs in 2024', `${NFL}&season=2024`, ['did not play', 'Chiefs']],
  ['nfl', 'QBs who never started for the Chiefs in 2024', `${NFL}&season=2024`, ['never started', 'Chiefs']],
  ['nfl', 'QBs who did not start in 2022', `${NFL}&season=2022`, ['did not start']],
  // an opponent is not the player's team
  ['nfl', 'QBs against the Chiefs', NFL, ['against', 'Chiefs']],

  // "or fewer than" starts a second condition; "or fewer" ends the first
  ['nfl', 'QBs with 200 dropbacks or fewer than 10 games', NFL, ['200 dropbacks or fewer', '10 games']],
  ['nfl', 'QBs with at least 200 dropbacks or more than 10 games', NFL, ['at least 200 dropbacks or more', '10 games']],
  ['nfl', 'QBs with 200+ dropbacks or more than 10 games in 2024', `${NFL}&season=2024`, ['200+ dropbacks or more', '10 games']],
  ['nfl', 'QBs with 200 or more dropbacks or more than 10 games', NFL, ['200 or more dropbacks or more', '10 games']],
  ['nfl', 'Chiefs QBs with 200 dropbacks or fewer in 2024', `${NFL}&pos_team=KC&dropbacks__lte=200&season=2024`, []],

  // "or before" with a year after it is a second span
  ['nfl', 'QBs 2020 and before 2023', NFL, ['2020 and before 2023']],
  ['nfl', 'QBs 2018 or since 2022', NFL, ['2018 or since 2022']],
  ['nfl', 'QBs before 2018 or since 2022', NFL, ['before 2018 or since 2022']],
  ['nfl', 'QBs since 2018 and before 2022', `${NFL}&season__gte=2018&season__lt=2022`, []],
  // and is about the year only when the phrase ends there
  ['nfl', 'Chiefs QBs in 2024 and after week 10', `${NFL}&pos_team=KC&season=2024`, ['after week 10']],
  ['nfl', 'Chiefs QBs 2024 and before the playoffs', `${NFL}&pos_team=KC&season=2024`, ['before', 'playoffs']],
  ['nfl', 'QBs 2018 or before Mahomes', `${NFL}&season=2018`, ['or before Mahomes']],
  ['nfl', 'Chiefs QBs 2024 and later games', `${NFL}&pos_team=KC&season=2024`, ['later games']],
  ['nfl', 'QBs 2024 or before', `${NFL}&season__lte=2024`, []],
  ['nfl', 'QBs 2024 or later with 200+ dropbacks', `${NFL}&dropbacks__gte=200&season__gte=2024`, []],
  ['nfl', 'QBs in 2020 or before with the Chiefs', `${NFL}&pos_team=KC&season__lte=2020`, []],
  ['nfl', '2024 or later Chiefs QBs', `${NFL}&pos_team=KC&season__gte=2024`, []],
  ['nfl', 'QBs 2024 or later, sorted by EPA/play', `${NFL}&season__gte=2024&order=-EPAplay`, []],
  ['nfl', 'QBs in 2024 or later than 2020', `${NFL}&season=2024`, ['or later', '2020']],
  ['nfl', 'QBs after 2020 or later', `${NFL}&season__gt=2020`, []],
  ['nfl', 'QBs 2024 or later only', `${NFL}&season__gte=2024`, []],
  ['nfl', 'QBs 2024 or later, Mahomes', `${NFL}&season__gte=2024`, ['Mahomes']],
  ['nfl', 'QBs 2024 or later success rate', `${NFL}&season__gte=2024`, ['success rate']],
  ['nfl', 'QBs 2024 or later not on the Chiefs', `${NFL}&pos_team__ne=KC&season__gte=2024`, []],
  ['nfl', 'QBs 2024 or later EPA/play over 0.2', `${NFL}&EPAplay__gt=0.2&season__gte=2024`, []],
  // after two years it covers both
  ['nfl', 'QBs 2024 or 2025 or later', `${NFL}&season__gte=2024`, []],
  ['nfl', 'QBs 2023-2024 or later', `${NFL}&season__gte=2023`, []],
  ['nfl', 'QBs 2023-2024 or earlier', `${NFL}&season__lte=2024`, []],
  ['nfl', 'QBs 2020 or 2024 or later', NFL, ['2020 or 2024 or later']],

  // a "no" or "not" that denies nothing
  ['nfl', 'yes or no: Chiefs QBs 2024', `${NFL}&pos_team=KC&season=2024`, ['yes or no']],
  ['nfl', 'yes or no Chiefs QBs 2024', `${NFL}&pos_team=KC&season=2024`, ['yes or no']],
  ['nfl', 'yes/no Chiefs QBs 2024', `${NFL}&pos_team=KC&season=2024`, ['yes/no']],
  ['nfl', 'No. Chiefs QBs', `${NFL}&pos_team=KC`, ['No']],
  ['nfl', 'No, Chiefs QBs', `${NFL}&pos_team=KC`, ['No']],
  ['nfl', 'why not Chiefs QBs', `${NFL}&pos_team=KC`, ['why not']],
  ['nfl', 'not only the Chiefs QBs 2024', `${NFL}&pos_team=KC&season=2024`, ['not']],
  ['nfl', 'No Chiefs QBs', `${NFL}&pos_team__ne=KC`, []],
  ['nfl', 'QBs: no Chiefs', `${NFL}&pos_team__ne=KC`, []],
  // everyone but one team, and neither of two
  ['nfl', 'everyone but the Jets QBs 2024', `${NFL}&pos_team__ne=NYJ&season=2024`, []],
  ['nfl', 'QBs, anyone but the Jets', `${NFL}&pos_team__ne=NYJ`, []],
  ['nfl', 'all but the Jets rushing', 'schema=nfl&table=rushing&pos_team__ne=NYJ', []],
  ['nfl', 'QBs on neither the Chiefs nor the Bills in 2024', `${NFL}&season=2024`, ['neither', 'Chiefs nor', 'Bills']],
  ['nfl', 'QBs not on the Chiefs nor the Bills', NFL, ['not', 'Chiefs nor', 'Bills']],
  ['nfl', 'neither the Jets QBs', NFL, ['neither', 'Jets']],
  ['nfl', 'QBs in neither 2020 nor 2021', NFL, ['neither 2020 nor 2021']],
  ['nfl', 'QBs with neither 200+ dropbacks nor 10+ games', NFL, ['neither 200+ dropbacks nor 10+ games']],

  // a player's name is not a school, on a college page too
  ['cfb', 'QBs named Washington', CFB, ['named Washington']],
  ['cfb', 'QBs called Rice in 2024', `${CFB}&season=2024`, ['called Rice']],
  ['cfb', 'DJ Rice rushing', 'schema=cfb&table=rushing', ['DJ Rice']],
  ['cfb', 'parker washington receiving', 'schema=cfb&table=receiving', ['parker washington']],
  ['nfl', 'DUKE JOHNSON 2019', 'schema=nfl&table=passing&season=2019', ['DUKE JOHNSON']],
  ['cfb', 'DUKE JOHNSON RUSHING', 'schema=cfb&table=rushing', ['DUKE JOHNSON']],
  // and a school with everyday words beside it is one
  ['nfl', 'DUKE QBS 2024', `${CFB}&team_id=150&season=2024`, []],
  ['cfb', 'HOUSTON RUSHING SINCE 2020', 'schema=cfb&table=rushing&team_id=248&season__gte=2020', []],
  ['cfb', 'washington receiving 2024', 'schema=cfb&table=receiving&team_id=264&season=2024', []],
  ['cfb', 'who led washington in rushing in 2023', 'schema=cfb&table=rushing&team_id=264&season=2023', ['led']],
  ['cfb', 'QBs on the team called Ohio State Buckeyes', `${CFB}&team_id=194`, ['team called']],
  ['cfb', 'clemson freshman QBs', `${CFB}&team_id=228`, ['freshman']],
  ['cfb', 'Rice freshman QBs', `${CFB}&team_id=242`, ['freshman']],
  ['cfb', 'rice or marshall wrs', 'schema=cfb&table=receiving&position_group=WR&team_id__in=242%2C276', []],
  ['cfb', 'Washington QBs named Penix', `${CFB}&team_id=264`, ['named Penix']],

  // seasons by the calendar
  ['nfl', 'QBs this season', `${NFL}&season=2026`, []],
  ['nfl', 'QBs last season', `${NFL}&season=2025`, []],
  ['nfl', 'QBs since last season', `${NFL}&season__gte=2025`, []],
  ['nfl', 'Alabama QBs this season', `${CFB}&team_id=333&season=2026`, []],
  ['mbb', 'Kansas this season', 'schema=mbb&table=player_box&team_id=2305&season=2027', []],
  // the season is the league's that is left once the teams are dropped
  ['mbb', 'Chiefs or Bills this season', 'schema=nfl&table=player_box&season=2026&pos_team__in=KC%2CBUF', []],
  ['mbb', 'Chiefs or Bills since last season', 'schema=nfl&table=player_box&season__gte=2025&pos_team__in=KC%2CBUF', []],
  ['nba', 'Chiefs or Bills this season', 'schema=nfl&table=player_box&season=2026&pos_team__in=KC%2CBUF', []],
  // two seasons joined, one of them relative: neither half alone
  ['nfl', 'QBs last season or this season', NFL, ['last season or this season']],
  ['nfl', 'QBs 2023 or last season', NFL, ['2023 or last season']],
  ['nfl', 'QBs last season and 2020-2022', NFL, ['last season and 2020-2022']],
  ['nfl', 'QBs since 2020 and before last season', `${NFL}&season__lt=2025&season__gte=2020`, []],
  ['nfl', 'QBs last season, 10+ games', `${NFL}&games__gte=10&season=2025`, []],
  // small words between two teams don't part them
  ['cfb', 'QBs on Alabama and on Georgia', `${CFB}&team_id__in=333%2C61`, []],
  ['cfb', 'QBs on Alabama or not on Georgia', CFB, ['Alabama or not', 'Georgia']],
  // shorter stretches: the tables are one row a season
  ['nfl', 'QBs last week', NFL, ['last week']],
  ['nfl', 'QBs in week 5', NFL, ['week 5']],
  ['nfl', 'QBs over the last 5 games', NFL, ['over', 'last 5 games']],
  ['nfl', 'QBs in the last 5+ games', NFL, ['last 5+ games']],
  ['nfl', 'QBs in the last 3 seasons', NFL, ['last 3 seasons']],
  ['nfl', 'QBs since January', NFL, ['since January']],
  ['nfl', 'QBs since January 2025', NFL, ['since January 2025']],
  ['nfl', 'QBs this year', NFL, ['this year']],
  ['nfl', 'QBs on 10/12/2025', NFL, ['10/12/2025']],
  ['nba', 'players last season', 'schema=cfb&table=', ['last season']], // no calendar for that league here
  ['nfl', 'QBs who may be qualified', `${NFL}&grid.q=1`, ['may']], // not the month
]);

test('"this season" turns over at midnight in New York, and has no answer between seasons', () => {
  const at = (schema: string, iso: string) => seasonsAt(schema, new Date(iso));
  // 2026-09-01 00:00 EDT is 04:00 UTC
  assert.deepEqual(at('nfl', '2026-09-01T03:59:59Z'), { current: null, last: 2025 });
  assert.deepEqual(at('nfl', '2026-09-01T04:00:00Z'), { current: 2026, last: 2025 });
  // the season keeps its name through February; 2027-03-01 00:00 EST is 05:00 UTC
  assert.deepEqual(at('cfb', '2027-01-15T12:00:00Z'), { current: 2026, last: 2025 });
  assert.deepEqual(at('cfb', '2027-03-01T04:59:59Z'), { current: 2026, last: 2025 });
  assert.deepEqual(at('cfb', '2027-03-01T05:00:00Z'), { current: null, last: 2026 });
  // basketball is named by the year it ends
  assert.deepEqual(at('mbb', '2026-11-01T04:00:00Z'), { current: 2027, last: 2026 });
  assert.deepEqual(at('wbb', '2026-04-30T12:00:00Z'), { current: 2026, last: 2025 });
  assert.deepEqual(at('wbb', '2026-07-04T12:00:00Z'), { current: null, last: 2026 });
  assert.equal(at('nba', '2026-12-30T12:00:00Z'), null);

  const july = { now: new Date('2026-07-04T12:00:00Z') };
  assert.deepEqual(ask('nfl', 'QBs this season', july).ignored, ['this season']);
  assert.equal(url('nfl', 'QBs last season', july), `${NFL}&season=2025`);
});

test('a list is one chip that names every value and the words it came from', () => {
  const question = 'WRs and TEs on the Bills or Chiefs in 2022 or 2024';
  const chips = ask('nfl', question).chips.filter((c) => c.kind !== 'league').sort((a, b) => a.label.localeCompare(b.label));
  assert.deepEqual(chips.map((c) => [c.label, c.display, c.span && question.slice(...c.span)]), [
    ['Season one of', '2022, 2024', '2022 or 2024'],
    ['Table', 'receiving · WR or TE', 'WRs and TEs'],
    ['Team', 'BUF or KC', 'Bills or Chiefs'],
  ]);
  const [season] = chips;
  assert.deepEqual(editChip(season, '2021, 2023')?.params, [['season__in', '2021,2023']]);
  assert.equal(editChip(season, '2021, 23'), null);
  assert.equal(editChip(season, ''), null);
});

test('a table kept for two positions says which words it came from', () => {
  const chips = ask('cfb', 'WRs and not TEs 2024').chips.filter((c) => c.kind === 'table');
  assert.deepEqual(chips.map((c) => [c.display, c.implied]), [['receiving', 'from WRs and not TEs']]);
});

test('a school is not read when the Data API has no college football', () => {
  const only = ask('nfl', 'Alabama QBs', { schemas: ['nfl'] });
  assert.deepEqual(only.ignored, ['Alabama']);
  assert.equal(only.chips.some((c) => c.kind === 'team'), false);
  assert.equal(ask('nfl', 'Alabama QBs', { schemas: ['nfl', 'cfb'] }).chips.some((c) => c.kind === 'team'), true);
});
