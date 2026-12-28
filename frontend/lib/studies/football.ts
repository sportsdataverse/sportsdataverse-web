import { z } from "zod";
import {
  count,
  id,
  groups,
  sum,
  round,
  mean,
  unique,
  study,
} from "./shared.ts";

const side = z.enum(["home", "away"]);
const field = z.int().min(1).max(99);
const kind = z.enum(["offense", "turnover", "return"]);
const drive = z.strictObject({
  play: id,
  team: side,
  kind,
  points: z.int().min(0).max(8),
  start: field.nullable(),
});
const band = (yard: number) => Math.floor(yard / 10);
export const fieldPosition = study(
  "Explain a football score",
  "Hobby",
  "Enter each possession once including scoreless drives. Give interception and kick returns their own play IDs under the scoring team. Include conversions in the score. Offensive starts run from own 1 to opponent 1 (99). Supply expected points for ten start bands, from 1–9 to 90–99.",
  z.strictObject({
    expected: z.array(z.number().min(0).max(8)).length(10),
    home: count,
    away: count,
    plays: z.array(drive).min(1).max(250),
  }),
  {
    expected: [0.5, 0.8, 1, 1.4, 1.7, 2, 2.8, 3, 4, 5],
    home: 3,
    away: 14,
    plays: [
      { play: "H1", team: "home", kind: "offense", points: 0, start: 15 },
      {
        play: "pick-six",
        team: "away",
        kind: "turnover",
        points: 7,
        start: null,
      },
      { play: "H2", team: "home", kind: "offense", points: 3, start: null },
      {
        play: "short-field",
        team: "away",
        kind: "offense",
        points: 7,
        start: 94,
      },
    ],
  },
  (input) => {
    const { plays, expected } = input;
    unique(plays, (p) => p.play);
    if (plays.some((p) => p.kind !== "offense" && p.start !== null))
      throw Error("Use null for starts on non-offensive scores.");
    const events = plays.map((p) => {
      const baseline = p.start === null ? null : expected[band(p.start)];
      return {
        ...p,
        baseline,
        execution: baseline === null ? null : round(p.points - baseline),
      };
    });
    const totals = side.options.map((team) => {
      const rows = events.filter((r) => r.team === team);
      const points = sum(rows.map((r) => r.points));
      if (points !== input[team])
        throw Error(
          "The " +
            team +
            " scores do not reconcile. Check conversions, returns and duplicate drives.",
        );
      const by = (k: z.infer<typeof kind>) =>
        sum(rows.filter((r) => r.kind === k).map((r) => r.points));
      const missing = rows.filter(
        (r) => r.kind === "offense" && r.start === null,
      );
      const baseline = sum(rows.map((r) => r.baseline ?? 0));
      const unknown = sum(missing.map((r) => r.points));
      return {
        Team: team,
        Points: points,
        "Starting field": round(baseline),
        Execution: round(by("offense") - unknown - baseline),
        "Unknown start points": unknown,
        "Missing starts": missing.length,
        Turnovers: by("turnover"),
        Returns: by("return"),
      };
    });
    return {
      note:
        "Home " +
        input.home +
        " · Away " +
        input.away +
        ". Execution is the difference from expected points on known starts. Missing starts stay separate.",
      tables: [
        { title: "Points by source", rows: totals },
        { title: "Possession detail", rows: events },
      ],
    };
  },
);

const seconds = z.int().min(0).max(60);
export const clock = study(
  "Replay a clock decision",
  "Developer",
  "Start at a historical snap with seconds remaining. Model the next snap using the supplied rules and elapsed times. A spike needs a running clock and a spare down. Exclude penalties, clock resets and automatic stoppages.",
  z.strictObject({
    snap: id,
    remaining: z.int().min(1).max(900),
    playSeconds: seconds,
    result: z.enum(["incomplete", "first down", "in bounds"]),
    nextDown: z.int().min(1).max(4),
    timeouts: z.int().min(0).max(3),
    rules: z.strictObject({
      firstDown: z.enum(["stop", "restart", "run"]),
      readySeconds: seconds,
      allowSpike: z.boolean(),
    }),
    nextSnapSeconds: seconds,
    spikeSetup: seconds,
    spikeSeconds: seconds.min(1),
  }),
  {
    snap: "Q4-15",
    remaining: 24,
    playSeconds: 6,
    result: "first down",
    nextDown: 1,
    timeouts: 1,
    rules: { firstDown: "restart", readySeconds: 4, allowSpike: true },
    nextSnapSeconds: 14,
    spikeSetup: 5,
    spikeSeconds: 2,
  },
  (r) => {
    if (r.result === "first down" && r.nextDown !== 1)
      throw Error("A first down must reset the down count.");
    const after = Math.max(0, r.remaining - r.playSeconds);
    const stop =
      r.result === "incomplete" ||
      (r.result === "first down" && r.rules.firstDown === "stop");
    const paused =
      r.result === "first down" && r.rules.firstDown === "restart"
        ? r.rules.readySeconds
        : 0;
    const cost = (n: number) => (stop ? 0 : Math.max(0, n - paused));
    const remaining = (n: number) => Math.max(0, after - n);
    const row = (choice: string, seconds: number, timeout = 0, down = 0) => ({
      Choice: choice,
      Remaining: seconds,
      Timeouts: r.timeouts - timeout,
      Down: seconds ? r.nextDown + down : null,
    });
    const rows = [
      row(
        stop ? "Clock stopped" : "Next snap",
        remaining(cost(r.nextSnapSeconds)),
      ),
    ];
    if (!stop && after > 0) {
      if (r.timeouts) rows.push(row("Immediate timeout", after, 1));
      if (
        r.rules.allowSpike &&
        r.nextDown < 4 &&
        r.spikeSetup >= paused &&
        remaining(cost(r.spikeSetup)) > 0
      )
        rows.push(
          row("Spike", remaining(cost(r.spikeSetup) + r.spikeSeconds), 0, 1),
        );
    }
    return {
      note:
        r.snap +
        " · " +
        after +
        " seconds after the play. Zero ends the period. Unavailable options are omitted.",
      tables: [{ title: "Options before the next full play", rows }],
    };
  },
);

const punt = z.strictObject({
  play: id,
  unit: id,
  start: field,
  landing: z.int().min(0).max(100).nullable(),
  result: z.enum(["return", "fair catch", "touchback"]),
  returnYards: z.int().min(-100).max(100),
  enforcement: z.int().min(-99).max(99),
});
const fair = {
  play: "P1",
  unit: "North",
  start: 30,
  landing: 75,
  result: "fair catch" as const,
  returnYards: 0,
  enforcement: 0,
};
export const punts = study(
  "Split punt value by unit",
  "Developer",
  "Use the kicking team’s field coordinates throughout. The receiving goal line is 100. A positive return moves toward the kicker. Positive enforcement helps the kicking team. Set the touchback spot in the same coordinates. Compare net yards within ten-yard start bands. Exclude scoring plays.",
  z.strictObject({ touchback: field, plays: z.array(punt).min(1).max(500) }),
  {
    touchback: 80,
    plays: [
      fair,
      { ...fair, play: "P2", result: "touchback", landing: 100 },
      {
        ...fair,
        play: "P3",
        unit: "East",
        result: "return",
        returnYards: 12,
        enforcement: 5,
      },
    ],
  },
  ({ plays, touchback }) => {
    unique(plays, (p) => p.play);
    const detail = plays.map((p) => {
      if (p.result !== "return" && p.returnYards)
        throw Error("Only returns may have return yards.");
      const spot = p.result === "touchback" ? touchback : p.landing;
      const end = spot === null ? null : spot - p.returnYards + p.enforcement;
      if (end !== null && (end <= 0 || end >= 100))
        throw Error("Post-play spot must be inside the field.");
      return {
        Play: p.play,
        Unit: p.unit,
        Start: p.start,
        Kick: p.landing === null ? null : p.landing - p.start,
        Touchback: p.landing === null ? null : spot! - p.landing,
        Return: -p.returnYards,
        Enforcement: p.enforcement,
        Net: end === null ? null : end - p.start,
      };
    });
    const rows = groups(
      detail,
      (r) => r.Unit + " · " + band(r.Start) * 10 + "s",
    ).map(([group, set]) => {
      const complete = set.filter((p) => p.Kick !== null && p.Net !== null);
      const average = (
        key: "Kick" | "Return" | "Touchback" | "Enforcement" | "Net",
      ) => (complete.length ? round(mean(complete.map((p) => p[key]!))) : null);
      return {
        Group: group,
        Attempts: set.length,
        Complete: complete.length,
        Kick: average("Kick"),
        Touchback: average("Touchback"),
        Return: average("Return"),
        Enforcement: average("Enforcement"),
        Net: average("Net"),
      };
    });
    return {
      note:
        "Only complete punts contribute to unit means. " +
        detail.filter((p) => p.Kick === null).length +
        " missing landing spots.",
      tables: [
        { title: "Unit and start band", rows },
        { title: "Punt detail", rows: detail },
      ],
    };
  },
);
