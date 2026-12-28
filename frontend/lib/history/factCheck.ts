import { z } from "zod";
import { fail, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const year = z.int().min(1900).max(2100);
const entry = z.strictObject({ id: key, date: z.iso.date(), season: year, value: z.number().min(0).max(1e8) });
const form = z.strictObject({
  claim: z.string().trim().max(150), game: key, action: z.enum(["Preview query", "Check claim"]),
  dataset: dataset.pipe(z.strictObject({
    team: key, statistic: key, complete: z.array(year).max(201), games: z.array(entry).min(1).max(1000),
  })),
});

export const factCheck: Report = async params => {
  const { claim, game, action, dataset: data } = form.parse(params);
  const parsed = /^(.+?) first (\d{1,6})\+ ([a-z]+) since (\d{4})\.?$/i.exec(claim);
  if (!parsed) fail("Use the stated first-since pattern, including the + sign.");
  const [, team, count, stat, start] = parsed;
  if (team.toLowerCase() !== data.team.toLowerCase() || stat.toLowerCase() !== data.statistic.toLowerCase())
    fail("Check that the claim names this team's metric.");
  distinct(data.games.map(g => g.id));
  const target = data.games.find(g => g.id === game);
  const since = year.parse(Number(start));
  const minimum = Number(count);
  if (!target || since > target.season) fail("Check the game and the starting season.");
  const query = { title: "Claim filters", rows: [{ Team: data.team, Statistic: data.statistic, Minimum: minimum,
    "First season": since, "Through season": target.season, "Before date": target.date, "Claimed game": target.id }],
    note: "Look for any earlier game meeting or exceeding the minimum. Up to 1,000 supplied records." };
  if (action === "Preview query") return [query];

  const eligible = data.games.filter(g => g.season >= since && g.season <= target.season && g.date <= target.date);
  const missing = Array.from({ length: target.season - since + 1 }, (_, i) => since + i)
    .filter(y => !data.complete.includes(y) || !eligible.some(g => g.season === y));
  const prior = eligible.filter(g => g.date < target.date);
  const matches = prior.filter(g => g.value >= minimum).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const near = prior.filter(g => g.value < minimum)
    .sort((a, b) => b.value - a.value || b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).slice(0, 3);
  const sameDay = eligible.filter(g => g.date === target.date && g.id !== target.id && g.value >= minimum);
  const verdict = target.value < minimum || matches.length ? "Refuted"
    : missing.length || sameDay.length ? "Inconclusive" : "Supported within supplied coverage";
  const row = (g: z.infer<typeof entry>, type: string) => ({
    Evidence: type, Game: g.id, Date: g.date, Season: g.season, Team: data.team, Statistic: data.statistic, Value: g.value,
  });
  const rows = [row(target, "Claimed"), ...matches.map(g => row(g, "Prior match")),
    ...sameDay.map(g => row(g, "Order unknown")), ...near.map(g => row(g, "Nearest below"))];
  // All text fields use the restricted key alphabet or fixed labels. No formulas or delimiters.
  const csv = [Object.keys(rows[0]).join(","), ...rows.map(r => Object.values(r).join(","))].join("\r\n");
  return [query, { title: verdict, rows, csv,
    note: matches.length + " prior matches · " + sameDay.length + " same-day matches with unknown order. Coverage gaps · " +
      (missing.join(", ") || "none declared") + ". Coverage relies on supplied season attestations." }];
};
