// Small, historical public assets only. Reviewed release bytes, never caller-supplied URLs.
export const assets = [
  ["2025.csv", "9b902b8daa45bcba3b9b5d51dd5def25650ad2326a1b76b765ea26cfcd9f665f"],
  ["2025.parquet", "6ed0379054d334930b82a4cd2b926f83c0965713ba52f9649aab42ce6b014fdc"],
  ["2024.csv", "697f11debc7dab338c93517336cb2d8c937958af3ed6c338d09172f0fe415f9b"],
  ["2024.parquet", "64eb06faa14378a4934ae360a6e6254c1e99b53968697b8a85a2927d68226229"],
  ["2026.csv", "0dc18ba96ec92c00f0782ccbf2830d226f5b381de2d0582b7de1f8ed158efc49"],
  ["2026.parquet", "9c4b244ebb5eca3ee53c387ff319d36b9b61726f3aed13d4d6aeb4343eb8a1e1"],
].map(([file, digest]) => ({
  file, digest,
  url: "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_team_season_stats/team_season_stats_" + file,
}));

export const example = `SELECT team_abbreviation AS team, sum(value) AS rebounds
FROM stats
WHERE stat_name = 'totalRebounds'
GROUP BY team
ORDER BY rebounds DESC, team`;
export const fields = "season, team_abbreviation, team_display_name, category, stat_name, stat_display_name, value";

// The browser also disables DuckDB external access after loading the tables.
// Accept one short SELECT, with plain identifiers and simple string literals.
export function previewSql(sql: string, detectOverflow = false) {
  const text = sql.trim().replace(/;$/, "");
  const plain = text.replace(/'[A-Za-z0-9 ._-]{0,80}'/g, "?");
  if (text.length > 2000 || !/^select\s/i.test(plain) || !/\bfrom\s+stats\b/i.test(plain) ||
      /[^a-z0-9_\s?.,()*/+<>=!-]|--|\/\*|\*\//i.test(plain) || text.includes("?") ||
      /\b(attach|install|load|pragma|call|copy|set|create|into|drop|alter|insert|update|delete|recursive|union)\b/i.test(plain) ||
      /\b(?:from|join)\s*\?/i.test(plain) ||
      [...plain.matchAll(/([a-z_][\w]*)\s*\(/gi)].some(m =>
        !/^(sum|avg|count|min|max|round|abs|nullif|coalesce|in|where|and|or|select|by)$/i.test(m[1]))) {
    throw new Error("Use one SELECT from stats with simple column names, filters and aggregates.");
  }
  return "SELECT * FROM (" + text + ") AS preview LIMIT " + (previewLimit + Number(detectOverflow));
}

export const previewLimit = 250;

export function limitPreview<T>(rows: T[]) {
  return { rows: rows.slice(0, previewLimit), truncated: rows.length > previewLimit };
}
