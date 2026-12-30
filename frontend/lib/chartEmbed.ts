import { SITE } from "./metadata.ts";
import { publicCharts, type PublicChart } from "./publicCharts.ts";
import { license } from "./publicData.ts";
import { example } from "./publicSql.ts";
import { releaseLinks } from "./qualityView.ts";
import { sqlExampleLink } from "./sqlExamples.ts";
import { csv } from "./workspaceQuery.ts";

// Only the reviewed, versioned chart supplies values and URLs. Keep the
// export helpers on the server, out of the shared chart renderer and editor.
export function chartEmbed(chart: PublicChart) {
  const { season, source, link } = chart;
  const links = releaseLinks({ slug: "nba-team-stats", year: season });
  const sql = sqlExampleLink(source.file, example);
  const markdown = `![${chart.alt}](${SITE}${chart.path})

[SportsDataverse · Chart details](${link}) · [ESPN team season CSV](${source.url})`;

  const rows = rankings(chart);
  const total = rows.reduce((sum, row) => sum + row.rebounds, 0);
  return { rows, total, links, sql, markdown };
}

function rankings(chart: PublicChart) {
  // Competition ranks in plot order. Tied values share the first position.
  return chart.rows.map(([team, rebounds]) => ({
    season: chart.season,
    rank: chart.rows.findIndex(([, n]) => n === rebounds) + 1,
    team,
    rebounds,
  }));
}

export const collectionId = "nba-rebounds-v1";

// Only listed snapshots can supply rows, origins, checksums or filenames.
// Keep multi-season data out of the page and out of the image renderer.
export function chartCsv(request: Request, id: string) {
  const charts = id === collectionId
    ? publicCharts.filter(chart => /^nba-rebounds-202[456]-v1$/.test(chart.id))
    : publicCharts.filter(chart => chart.id === id);
  if (!charts.length || new URL(request.url).search) return new Response(null, { status: 404 });

  const rows = charts.flatMap(chart => rankings(chart).map(row => ({
    ...row, chart: chart.link, source: chart.source.url, sha256: chart.source.digest,
    attribution: "ESPN via SportsDataverse", license,
  })));
  return new Response(csv(rows), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + id + '.csv"',
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=86400",
  } });
}
