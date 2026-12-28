import { assets, example } from "../publicSql.ts";
export const releases = assets.filter((a) => a.file.endsWith(".csv"));
export function citation(hash: string) {
  const asset = releases.find((a) => a.digest === hash);
  if (!asset) return null;
  const year = asset.file.slice(0, 4);
  const path = "/workspace/studies?revision=" + asset.digest;
  const title = "NBA " + year + " total rebounds by team";
  const url = "https://www.sportsdataverse.org" + path;
  const text =
    "SportsDataverse. " +
    title +
    ". CSV SHA256 " +
    asset.digest +
    ". " +
    url +
    "\n" +
    example;
  const bib =
    "@misc{sdv" +
    year +
    hash.slice(0, 8) +
    ",\n  author = {{SportsDataverse}},\n  title = {" +
    title +
    "},\n  year = {" +
    year +
    "},\n  url = {" +
    url +
    "},\n  note = {Sum of totalRebounds by team, CSV SHA256 " +
    asset.digest +
    "}\n}";
  return { title, text, bib, path, file: "/api/public/sql/" + asset.file };
}
