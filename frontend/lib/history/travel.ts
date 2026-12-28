import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const location = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);
const utc = z.iso.datetime().transform(Date.parse);
const game = z.strictObject({
  game: key, opponent: key, strength: z.number().min(0).max(100).nullable(),
  venue: z.enum(["Home", "Away", "Neutral"]), zone: z.string().min(1).max(60),
  location: location.nullable(), tip: utc, end: utc.nullable(),
  postponed: z.boolean(), replacement: utc.nullable(),
});
const input = z.strictObject({ team: key, dataset: dataset.pipe(z.array(game).min(1).max(200)) });

function distance(a: z.infer<typeof location>, b: z.infer<typeof location>) {
  const rad = Math.PI / 180;
  const h = Math.sin((a[0] - b[0]) * rad / 2) ** 2
    + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((a[1] - b[1]) * rad / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(Math.min(h, 1))));
}

function localClock(zone: string) {
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
  } catch { fail("Enter a valid time zone for each venue."); }
}

export const travel: Report = async params => {
  const q = input.parse(params);
  distinct(q.dataset.map(g => g.game));
  const games = q.dataset.flatMap(g => {
    const clock = localClock(g.zone);
    if (!g.postponed && g.replacement !== null) fail("Mark rescheduled games as postponed.");
    const start = g.postponed ? g.replacement : g.tip;
    if (g.end !== null && (start === null || g.end <= start)) fail("End times must follow the actual tip.");
    return start === null ? [] : [{ ...g, start, clock }];
  }).sort((a, b) => a.start - b.start);

  const rows = games.map((g, i) => {
    const prev = games[i - 1];
    if (prev && (prev.start === g.start || (prev.end !== null && prev.end > g.start)))
      fail("Overlapping games in this itinerary.");
    const day = (stamp: number) => Date.parse(g.clock.format(stamp).slice(0, 10));
    return {
      Game: g.game, Opponent: g.opponent, Strength: g.strength, Venue: g.venue,
      "Local tip": g.clock.format(g.start), Zone: g.zone, Rescheduled: g.postponed,
      "Hours between tips": prev ? round((g.start - prev.start) / 3600000) : null,
      "Rest hours": prev && prev.end !== null ? round((g.start - prev.end) / 3600000) : null,
      "Back-to-back": prev ? day(g.start) - day(prev.start) === 86400000 : null,
      "Travel km": prev?.location && g.location ? distance(prev.location, g.location) : null,
    };
  });
  return [{ title: q.team + " · Venue itinerary", rows,
    note: (q.dataset.length - games.length) + " postponements without new dates excluded. Rest starts at the previous known finish. Back-to-backs use consecutive tip dates in the destination zone. Travel is straight-line distance between venues, including neutral sites." }];
};
