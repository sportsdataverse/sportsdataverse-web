import { datasets, license } from "./publicData.ts";
import { hasScore, records } from "./publicLookup.ts";
import type { relationships } from "./teamRelationships.ts";
import type { Cluster, Study } from "./relationshipBootstrap.ts";

export function studies({ rows, summary, horizontal, vertical, selected }: NonNullable<ReturnType<typeof relationships>>) {
  const options: Study[] = [];
  const year = summary.year;
  if (selected) {
    options.push({
      year, unit: "team", x: horizontal.label, y: vertical.label,
      source: summary.source, sha256: summary.sha256, license,
      population: "Teams with at least " + summary.minimum_games + " games. Omit the selected team.",
      exclude: selected.code, clusters: rows.map(r => ({ key: r.code, pairs: [[r.x, r.y]] })),
    });
  }
  const source = datasets.find(d => d.slug === "nba-schedule")?.releases.find(r => r.year === year);
  if (source) {
    // A separate game example. Each final supplies two dependent team observations.
    const clusters = records.filter(r => r.kind === "Game" && r.league === "NBA" && r.season === year)
      .sort((a, b) => b.date!.localeCompare(a.date!) || a.ref.localeCompare(b.ref))
      .flatMap<Cluster>(r => {
        if (!hasScore(r.scores)) return [];
        const [away, home] = r.scores;
        return [{ key: r.ref, pairs: [[away, home], [home, away]] }];
      }).slice(0, 50);
    if (clusters.length === 50) options.push({
      year, unit: "game", x: "Team points", y: "Opponent points",
      source: source.url, sha256: source.sha256, license, clusters,
      population: "Latest 50 completed NBA games by game date and ascending public reference. Omit the first game in that order.",
      exclude: clusters[0].key,
    });
  }
  return options;
}
