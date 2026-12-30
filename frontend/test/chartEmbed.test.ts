import test from "node:test";
import assert from "node:assert/strict";
import { chartEmbed } from "../lib/chartEmbed.ts";
import { SITE } from "../lib/metadata.ts";
import { publicCharts } from "../lib/publicCharts.ts";
import { license } from "../lib/publicData.ts";
import { example } from "../lib/publicSql.ts";
import { sqlStart } from "../lib/sqlExamples.ts";

test("each chart resolves to its own version and exact season across formats and data tools", () => {
  for (const chart of publicCharts) {
    const { season } = chart;
    const { markdown, links, sql } = chartEmbed(chart);
    const id = "nba-rebounds-" + season + "-v1";
    assert.equal(chart.id, id);
    assert.equal(chart.link, SITE + "/data/embeds#" + id);
    assert.ok(chart.snippet.includes(chart.link));
    assert.ok(markdown.startsWith(`![${chart.alt}](${SITE}/api/public/charts/${id})`));
    assert.ok(markdown.includes(`[SportsDataverse · Chart details](${chart.link})`));
    assert.ok(markdown.includes(`[ESPN team season CSV](${chart.source.url})`));
    const query = "?dataset=nba-team-stats&season=" + season;
    assert.equal(links.catalog, "/data/catalog" + query);
    assert.equal(links.path, "/data/quality" + query);
    assert.equal(sql, "/data/sql?file=" + season + ".csv&example=rebounds");
    const params = new URL(sql, SITE).searchParams;
    const preset = sqlStart(params.get("file")!, params.get("example")!);
    assert.equal(preset.invalid, false);
    assert.equal(preset.file, chart.source.file);
    assert.equal(preset.example.sql, example);
  }
});

test("competition ranks preserve tied third place and CSV rows reproduce the plotted leaders", () => {
  const totals: Record<number, number> = { 2024: 18787, 2025: 19084, 2026: 18531 };
  for (const chart of publicCharts) {
    const { rows, total, download } = chartEmbed(chart);
    const ranks = chart.season === 2024 ? [1, 2, 3, 3, 5] : [1, 2, 3, 4, 5];
    assert.deepEqual(rows.map(row => row.rank), ranks);
    assert.deepEqual(rows.map(row => [row.team, row.rebounds]), chart.rows);
    assert.equal(total, totals[chart.season]);
    const [header, ...lines] = download.split("\r\n");
    assert.equal(header, '"season","rank","team","rebounds","chart","source","sha256","attribution","license"');
    assert.deepEqual(lines, chart.rows.map(([team, n], i) =>
      [chart.season, ranks[i], team, n, chart.link, chart.source.url, chart.source.digest,
        "ESPN via SportsDataverse", license].map(value => '"' + value + '"').join(",")));
  }
});
