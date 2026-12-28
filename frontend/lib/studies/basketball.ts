import { z } from "zod";
import { count, id, round, study, unique } from "./shared.ts";
const team = z.enum(["home", "away"]);
const event = z.strictObject({
  play: id,
  possession: id,
  team,
  kind: z.enum([
    "basket",
    "free throw",
    "technical",
    "turnover",
    "offensive rebound",
    "substitution",
    "reversal",
  ]),
  points: z.int().min(0).max(3),
  reverses: id.optional(),
  home: count,
  away: count,
});
type Play = z.infer<typeof event>;

function corrected(plays: Play[]) {
  unique(plays, (p) => p.play);
  const ledger = { home: 0, away: 0 };
  const active = new Map<string, Play>();
  for (const p of plays) {
    if (p.kind === "reversal") {
      const original = active.get(p.reverses ?? "");
      if (!original || p.team !== original.team || p.points !== 0)
        throw Error(
          "Reference an earlier, active scoring play on the same team.",
        );
      ledger[p.team] -= original.points;
      active.delete(original.play);
    } else {
      const valid =
        p.kind === "basket"
          ? [2, 3]
          : ["technical", "free throw"].includes(p.kind)
            ? [1]
            : [0];
      if (p.reverses !== undefined || !valid.includes(p.points))
        throw Error("Unexpected points or reversal at " + p.play);
      if (p.points > 0) active.set(p.play, p);
      ledger[p.team] += p.points;
    }
    if (ledger.home !== p.home || ledger.away !== p.away)
      throw Error("Score mismatch after " + p.play);
  }
  return plays.map((p) => ({
    ...p,
    credited: active.get(p.play)?.points ?? 0,
  }));
}

const start = {
  play: "a",
  possession: "1",
  team: "home" as const,
  kind: "basket" as const,
  points: 2,
  home: 2,
  away: 0,
};
export const runs = study(
  "Explain a scoring run",
  "Hobby",
  "Enter a completed game in play order from 0–0 with scores after each event. A reversal voids the entire referenced score. The largest net run for each side uses final credited points and includes intervening substitutions, turnovers and rebounds.",
  z.array(event).min(1).max(1200),
  [
    start,
    {
      ...start,
      play: "b",
      team: "away",
      kind: "technical",
      points: 1,
      away: 1,
    },
    {
      ...start,
      play: "c",
      team: "away",
      kind: "reversal",
      reverses: "b",
      points: 0,
    },
    {
      ...start,
      play: "d",
      kind: "offensive rebound",
      possession: "2",
      points: 0,
    },
    { ...start, play: "e", possession: "2", home: 4 },
  ],
  (input) => {
    const timeline = corrected(input);
    const windows = team.options.flatMap((t) => {
      let best = 0,
        begin = 0,
        end = 0,
        sum = 0,
        next = 0;
      timeline.forEach((event, i) => {
        if (!event.credited) return;
        if (sum <= 0) {
          next = i;
          sum = 0;
        }
        sum += event.team === t ? event.credited : -event.credited;
        if (sum > best) {
          best = sum;
          begin = next;
          end = i;
        }
      });
      if (!best) return [];
      const rows = timeline.slice(begin, end + 1);
      const scored = rows.reduce(
        (n, r) => n + (r.team === t ? r.credited : 0),
        0,
      );
      return [
        {
          title:
            t +
            " · " +
            scored +
            "–" +
            (scored - best) +
            " from play " +
            rows[0].play,
          rows,
        },
      ];
    });
    const last = input[input.length - 1];
    return {
      note:
        "Final " +
        last.home +
        "–" +
        last.away +
        " · " +
        input.length +
        " verified score updates. The timeline retains the original scoreboard and corrected credit.",
      tables: [...windows, { title: "Full timeline", rows: timeline }],
    };
  },
);

const shot = z.strictObject({
  play: id,
  direction: z.enum(["left", "right"]),
  location: z
    .tuple([z.number().min(0).max(94), z.number().min(0).max(50)])
    .nullable(),
});
const sample = z.strictObject({
  attempts: count,
  possessions: count.min(1),
  shots: z.array(shot).max(3000),
});
function normalize(input: z.infer<typeof sample>) {
  unique(input.shots, (r) => r.play);
  if (input.attempts !== input.shots.length)
    throw Error(
      "Shot list and box score disagree. Include null locations for missing coordinates.",
    );
  const bins = new Map<number, number>();
  let missing = 0;
  for (const { location, direction } of input.shots) {
    if (!location) {
      missing++;
      continue;
    }
    const [x, y] = location;
    const u = direction === "left" ? x : 94 - x,
      v = direction === "left" ? y : 50 - y;
    const key =
      Math.min(18, Math.floor(u / 5)) + 19 * Math.min(9, Math.floor(v / 5));
    bins.set(key, (bins.get(key) ?? 0) + 1);
  }
  return {
    bins,
    missing,
    rate: (key: number) => ((bins.get(key) ?? 0) * 100) / input.possessions,
  };
}
export const shotMap = study(
  "Map defensive shot changes",
  "Developer",
  "Use the same opponents in both samples. Enter all attempts in feet on a 94 × 50 court and the basket attacked. Both maps face left. Each square represents a five-foot bin, clipped at the far edge. Stronger contrast indicates more attempts per 100 possessions.",
  z.strictObject({ usual: sample, defense: sample }),
  {
    usual: {
      attempts: 2,
      possessions: 10,
      shots: [
        { play: "a", direction: "left", location: [5, 25] },
        { play: "b", direction: "left", location: [28, 35] },
      ],
    },
    defense: {
      attempts: 3,
      possessions: 10,
      shots: [
        { play: "c", direction: "right", location: [89, 25] },
        { play: "d", direction: "left", location: [5, 25] },
        { play: "e", direction: "right", location: null },
      ],
    },
  },
  ({ usual, defense }) => {
    const a = normalize(usual),
      b = normalize(defense);
    const keys = [...new Set([...a.bins.keys(), ...b.bins.keys()])].sort(
      (x, y) => x - y,
    );
    const rows = keys.map((k) => ({
      X: (k % 19) * 5,
      Y: Math.floor(k / 19) * 5,
      Usual: a.bins.get(k) ?? 0,
      Defense: b.bins.get(k) ?? 0,
      "Usual rate": round(a.rate(k)),
      "Defense rate": round(b.rate(k)),
      Change: round(b.rate(k) - a.rate(k)),
    }));
    const max = Math.max(0, ...keys.flatMap((k) => [a.rate(k), b.rate(k)]));
    const maps = [a, b].map((s, i) => ({
      name: i ? "Against defense" : "Usual",
      cells: [...s.bins].map(([k, n]) => ({
        x: k % 19,
        y: Math.floor(k / 19),
        count: n,
        intensity: s.rate(k) / max,
      })),
    }));
    return {
      note:
        "Usual " +
        usual.attempts +
        " attempts (" +
        a.missing +
        " unlocated). Defense " +
        defense.attempts +
        " (" +
        b.missing +
        " unlocated). Rates include all possessions. Peak rate " +
        round(max) +
        ".",
      maps,
      tables: rows.length
        ? [{ title: "Bin origins in feet and attempts per 100", rows }]
        : [],
    };
  },
);

const trend = z.strictObject({
  seconds: count,
  event: z.enum(["in", "out", "personal", "technical", "disqualified"]),
});
export const fouls = study(
  "Estimate foul trouble minutes",
  "Developer",
  "Track one player from tip using cumulative game seconds. Enter every substitution and foul, plus a usual minutes range for comparable games. Supply the competition’s foul limit and whether technicals count. A foul-out ends the current stint.",
  z.strictObject({
    player: id,
    starter: z.boolean(),
    duration: count.min(1),
    usualMinutes: z.tuple([z.number().min(0), z.number().min(0)]),
    limit: z.int().min(1).max(10),
    technicalCounts: z.boolean(),
    events: z.array(trend).max(500),
  }),
  {
    player: "Lee",
    starter: true,
    duration: 2400,
    usualMinutes: [28, 32],
    limit: 5,
    technicalCounts: false,
    events: [
      { seconds: 1190, event: "personal" },
      { seconds: 1191, event: "out" },
      { seconds: 1400, event: "in" },
      { seconds: 1500, event: "technical" },
      { seconds: 1800, event: "disqualified" },
    ],
  },
  (r) => {
    const [low, high] = r.usualMinutes;
    if (low > high || high * 60 > r.duration)
      throw Error("Usual minutes must be an ordered range within game length.");
    let active = r.starter,
      removed = false,
      last = 0,
      played = 0,
      fouls = 0;
    const rows = r.events.map(({ seconds, event }) => {
      if (seconds < last || seconds > r.duration || removed)
        throw Error("Check order, duration and disqualification.");
      if (!active && event === "personal")
        throw Error("A personal foul requires a player on court.");
      if (active) played += seconds - last;
      last = seconds;
      if (event === "in" || event === "out") {
        if (active === (event === "in")) throw Error("Duplicate substitution.");
        active = event === "in";
      } else {
        if (
          event === "personal" ||
          (event === "technical" && r.technicalCounts)
        )
          fouls++;
        if (event === "disqualified" || fouls >= r.limit) {
          removed = true;
          active = false;
        }
      }
      return {
        Seconds: seconds,
        Event: event,
        Fouls: fouls,
        Minutes: round(played / 60),
        Status: removed ? "Disqualified" : active ? "On court" : "Bench",
      };
    });
    if (active) played += r.duration - last;
    const minutes = played / 60;
    return {
      note:
        r.player +
        " played " +
        round(minutes) +
        " minutes. Difference from usual range " +
        round(minutes - high) +
        " to " +
        round(minutes - low) +
        " minutes. This comparison cannot establish causation.",
      tables: rows.length ? [{ title: "Fouls and substitutions", rows }] : [],
    };
  },
);
