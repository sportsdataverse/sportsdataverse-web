import { SITE } from "./metadata.ts";
import type { PublicChart } from "./publicCharts.ts";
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

  // Competition ranks in plot order. Tied values share the first position.
  const rows = chart.rows.map(([team, rebounds]) => ({
    season,
    rank: chart.rows.findIndex(([, n]) => n === rebounds) + 1,
    team,
    rebounds,
  }));
  const total = rows.reduce((sum, row) => sum + row.rebounds, 0);
  const download = csv(rows.map(row => ({
    ...row, chart: link, source: source.url, sha256: source.digest,
    attribution: "ESPN via SportsDataverse", license,
  })));
  return { rows, total, links, sql, markdown, download };
}
