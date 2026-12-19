// Preloaded only in check-platform's disposable Next process. Replay the
// 2026-12-19 GitHub release projection with the two CSVs used by checkExplore.
const releases = "https://api.github.com/repos/sportsdataverse/sportsdataverse-data/releases";
const tag = "cfb_team_summaries_weekly";
const release = {
  tag_name: tag, name: tag, published_at: "2026-08-01T02:44:38Z",
  html_url: `https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/${tag}`,
  assets: [
    { name: `${tag}_2025.csv`, size: 17496268, updated_at: "2026-12-15T05:34:22Z" },
    { name: `${tag}_2026.csv`, size: 16704097, updated_at: "2026-12-19T09:42:11Z" },
  ],
};
const original = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = input.url ?? String(input);
  if (url === `${releases}?per_page=100&page=1`) return Promise.resolve(Response.json([release]));
  if (url === `${releases}/tags/${tag}`) return Promise.resolve(Response.json(release));
  return original(input, init);
};
