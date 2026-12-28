import { z } from "zod";
import {
  id,
  value,
  time,
  groups,
  unique,
  mean,
  round,
  study,
} from "./shared.ts";

const event = z.strictObject({
  game: id,
  player: id,
  event: id,
  definition: id,
  value,
  published: time,
});
const join = (r: z.infer<typeof event>) =>
  [r.game, r.player, r.event].join("|");
const first = {
  game: "g1",
  player: "Lee",
  event: "assist-7",
  definition: "assist",
  value: 0,
  published: "2025-01-01T10:00:00Z",
};
const board = {
  ...first,
  player: "TEAM",
  event: "rebound-9",
  definition: "team rebound",
  value: 1,
};
export const reconcile = study(
  "Reconcile two box scores",
  "Developer",
  "Match one stat per game, player and play ID. Use TEAM for team stats. A later timestamp suggests a revision but does not prove which source is correct.",
  z.strictObject({
    left: z.array(event).min(1).max(1000),
    right: z.array(event).min(1).max(1000),
  }),
  {
    left: [first, board],
    right: [
      { ...first, published: "2025-01-01T11:00:00Z", value: 1 },
      { ...board, definition: "individual rebound", value: 0 },
    ],
  },
  ({ left, right }) => {
    unique(left, join);
    unique(right, join);
    const a = new Map(left.map((r) => [join(r), r])),
      b = new Map(right.map((r) => [join(r), r]));
    const rows = [...new Set([...a.keys(), ...b.keys()])].map((k) => {
      const x = a.get(k),
        y = b.get(k),
        r = x ?? y!;
      const reason =
        !x || !y
          ? "Unmatched"
          : x.definition !== y.definition
            ? "Definition"
            : x.value === y.value
              ? "Agrees"
              : x.published !== y.published
                ? "Timing differs"
                : "Unresolved";
      return {
        Game: r.game,
        Player: r.player,
        Play: r.event,
        Reason: reason,
        Left: x?.value,
        Right: y?.value,
        "Left stat": x?.definition,
        "Right stat": y?.definition,
        "Left UTC": x?.published,
        "Right UTC": y?.published,
      };
    });
    return {
      note:
        rows.filter((r) => r.Reason !== "Agrees").length +
        " plays need review. Match the play ID to the source rows below.",
      tables: [
        { title: "Comparison", rows },
        { title: "Left evidence", rows: left },
        { title: "Right evidence", rows: right },
      ],
    };
  },
);

const cutoff = "2025-01-01T12:00:00Z";
const feature = z.strictObject({ name: id, published: time.nullable(), value });
export const leakage = study(
  "Audit prediction cutoffs",
  "Scale",
  "One record per training row. Enter timestamps in UTC to the second, or null when publication time is unknown. A problem with one feature excludes the full row.",
  z
    .array(
      z.strictObject({
        row: id,
        cutoff: time,
        features: z.array(feature).min(1).max(50),
      }),
    )
    .min(1)
    .max(1000),
  [
    {
      row: "one",
      cutoff,
      features: [{ name: "minutes", value: 30, published: first.published }],
    },
    {
      row: "two",
      cutoff,
      features: [
        { name: "injury", value: 1, published: "2025-01-02T12:00:00Z" },
        { name: "points", value: 20, published: null },
      ],
    },
  ],
  (rows) => {
    unique(rows, (r) => r.row);
    const issues = rows.flatMap((r) => {
      unique(r.features, (f) => f.name);
      return r.features
        .filter((f) => !f.published || f.published > r.cutoff)
        .map((f) => ({
          Row: r.row,
          Feature: f.name,
          Issue: f.published ? "Late" : "Unknown",
          Published: f.published,
          Cutoff: r.cutoff,
        }));
    });
    const rejected = new Set(issues.map((r) => r.Row)),
      clean = rows.filter((r) => !rejected.has(r.row));
    return {
      note:
        rejected.size +
        " rows excluded. " +
        clean.length +
        " retained for download.",
      tables: issues.length
        ? [{ title: "Quarantined features", rows: issues }]
        : [],
      download: clean,
    };
  },
);

const forecast = z.strictObject({ published: time, value }).nullable();
const paired = {
  game: "g1",
  cutoff,
  model: { published: first.published, value: 98 },
  baseline: { published: first.published, value: 105 },
  actual: 100,
};
export const baseline = study(
  "Compare paired forecasts",
  "Developer",
  "Supply the same baseline throughout, such as a prior-season average. Use null for missing forecasts. Errors are mean absolute differences, grouped by UTC cutoff month. Positive gains favor your model.",
  z
    .array(
      z.strictObject({
        game: id,
        cutoff: time,
        model: forecast,
        baseline: forecast,
        actual: value,
      }),
    )
    .min(1)
    .max(2500),
  [paired, { ...paired, game: "g2", model: null }],
  (rows) => {
    unique(rows, (r) => r.game);
    const paired = rows.flatMap(({ game, cutoff, model, baseline, actual }) =>
      !model ||
      !baseline ||
      model.published > cutoff ||
      baseline.published > cutoff
        ? []
        : [
            {
              game,
              month: cutoff.slice(0, 7),
              model: Math.abs(model.value - actual),
              baseline: Math.abs(baseline.value - actual),
            },
          ],
    );
    const byMonth = groups(paired, (r) => r.month).map(([month, games]) => {
      const base = mean(games.map((r) => r.baseline)),
        fit = mean(games.map((r) => r.model));
      return {
        Month: month,
        Games: games.length,
        Model: round(fit),
        Baseline: round(base),
        Gain: round(base - fit),
      };
    });
    return {
      note:
        paired.length +
        " paired games. " +
        (rows.length - paired.length) +
        " missing or late forecasts excluded.",
      tables: paired.length
        ? [
            { title: "Mean absolute error", rows: byMonth },
            { title: "Absolute error per game", rows: paired },
          ]
        : [],
    };
  },
);
