import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import generateSitemap from '../lib/sitemap.ts';
import { errors, fields, firstAnswer, firstCode, limits, liveCode, queries, seasonCode } from '../lib/graphqlGuide.ts';

const page = readFileSync('app/(site)/api-docs/graphql/page.tsx', 'utf8');
const guide = readFileSync('lib/graphqlGuide.ts', 'utf8');

test('the GraphQL guide is a 404 while its flag is off, and noindexed until it is on for everyone', () => {
  assert.match(page, /export default async function GraphqlGuidePage\(\) \{\s*if \(!\(await isFlagOn\("graphql_docs"\)\)\) notFound\(\);/);
  assert.match(page, /generateMetadata\(\)[^{]*\{\s*if \(!\(await isFlagOn\("graphql_docs"\)\)\) return \{\};/);
  assert.match(page, /\.\.\.\(audience\("graphql_docs"\)\.everyone \? \{\} : \{ robots: \{ index: false \} \}\)/);
  assert.match(page, /export const dynamic = "force-dynamic";/);
});

test('the guide is in the sitemap only while its flag is on for everyone', async () => {
  const before = process.env.SDV_FLAG_GRAPHQL_DOCS;
  try {
    for (const [value, expected] of [[undefined, false], ['off', false], ['admin', false], ['team,commercial', false], ['on', true]] as const) {
      if (value === undefined) delete process.env.SDV_FLAG_GRAPHQL_DOCS;
      else process.env.SDV_FLAG_GRAPHQL_DOCS = value;
      assert.equal((await generateSitemap()).includes('/api-docs/graphql</loc>'), expected, String(value));
    }
  } finally {
    if (before === undefined) delete process.env.SDV_FLAG_GRAPHQL_DOCS;
    else process.env.SDV_FLAG_GRAPHQL_DOCS = before;
  }
});

test('/api-docs links the guide only behind its flag', () => {
  const docs = readFileSync('app/(site)/api-docs/page.tsx', 'utf8');
  assert.match(docs, /\{\(await isFlagOn\("graphql_docs"\)\) && \(\s*<p[^>]*><Link[^>]*href="\/api-docs\/graphql"/);
  assert.equal(docs.split('/api-docs/graphql').length, 2);
});

test('the guide names no plan and no price', () => {
  const text = page.replace(/^import .*$/gm, '') + guide;
  // "Live updates" is a feature; the plan called Live is not to be named
  assert.doesNotMatch(text, /\b(Enterprise|Scale|Hobby|Developer|Academic|Pro plan|Live plan|on Live|Live or|Plus plan)\b/);
  assert.doesNotMatch(text, /\$\d|per month|\/mo\b|\/pricing/);
});

test('every example sends the query the guide explains, and carries the key in a header', () => {
  for (const code of [...Object.values(firstCode)]) assert.ok(code.includes(queries.first));
  for (const code of Object.values(seasonCode)) assert.ok(code.includes(queries.season));
  for (const code of [firstCode.curl, liveCode.curl]) assert.match(code, /-H "Authorization: Bearer \$SDV_API_KEY"/);
  // curl's -d body is JSON: a query with a raw line break in it is refused
  const body = JSON.parse(liveCode.curl.match(/-d '(.*)'$/s)![1]) as { query: string };
  assert.match(body.query, /^subscription \{ liveGame\(league: NFL, gameId: "GAME_ID"\)/);
  for (const query of Object.values(queries)) {
    assert.equal(query.split('{').length, query.split('}').length, query);
    assert.doesNotMatch(query, /'/, 'curl and R quote the query with single quotes');
  }
});

test('the answer shown is the shape the first query asks for', () => {
  const { data, extensions } = JSON.parse(firstAnswer);
  assert.deepEqual(Object.keys(data.game), ['homeTeamName', 'homePoints', 'awayTeamName', 'awayPoints', 'boxScore', 'plays']);
  assert.deepEqual(Object.keys(data.game.boxScore[0]), ['teamName', 'totalYards', 'turnovers']);
  assert.equal(data.game.plays.nodes.length, 2);
  // one game, two box scores and two plays
  assert.deepEqual(extensions.cost, { rows: 5, units: 1 });
});

test('the tables have one row a name, all filled in', () => {
  for (const rows of [fields, limits, errors]) {
    assert.equal(new Set(rows.map(([name]) => name)).size, rows.length);
    for (const row of rows) assert.ok(row.every((cell) => cell.trim()), row[0]);
  }
});
