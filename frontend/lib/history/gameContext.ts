import { z } from "zod";
import { dataset, distinct, key, margin } from "./sportsInput.ts";

const game = z.strictObject({
  game: key, opponent: key, date: z.iso.date(), venue: z.enum(["Home", "Neutral", "Away"]),
  margin, strength: z.number().min(0).max(100), restHours: z.number().min(0).max(8760),
  travelKm: z.number().min(0).max(21000),
});
export type Game = z.infer<typeof game>;
export const schedule = dataset.pipe(z.array(game).max(500)).transform(rows => {
  distinct(rows.map(g => g.game));
  return rows.sort((a, b) => a.date.localeCompare(b.date) || (a.game < b.game ? -1 : 1));
});
