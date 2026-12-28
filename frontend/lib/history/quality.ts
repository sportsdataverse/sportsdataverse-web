import { squarebin } from "@sportsdataverse/sdvplot/bins";
import { z } from "zod";
import { round, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const shot = z.strictObject({
  game: key, id: key, value: z.union([z.literal(2), z.literal(3)]),
  made: z.boolean(), probability: z.number().min(0).max(1),
  basket: z.enum(["left", "right"]),
  location: z.tuple([z.number().min(0).max(94), z.number().min(0).max(50)]).nullable(),
});
const form = z.strictObject({ model: key, dataset: dataset.pipe(z.array(shot).min(1).max(2000)) });

function rates(attempts: z.infer<typeof shot>[]) {
  const actual = attempts.reduce((n, s) => n + (s.made ? s.value : 0), 0) / attempts.length;
  const expected = attempts.reduce((n, s) => n + s.value * s.probability, 0) / attempts.length;
  return { Attempts: attempts.length, Observed: round(actual), Expected: round(expected), Difference: round(actual - expected) };
}

export const quality: Report = async params => {
  const { model, dataset: shots } = form.parse(params);
  distinct(shots.map(s => s.game + "/" + s.id));
  const located = shots.flatMap(s => {
    if (!s.location) return [];
    const [x, y] = s.location;
    return [{ ...s, x: s.basket === "left" ? x : 94 - x, y: s.basket === "left" ? y : 50 - y }];
  });
  // Offset two-foot squares to start at zero. Include the outer boundary in the last square.
  const bins = squarebin(located, { side: 2, x: s => Math.min(93, s.x) - 1, y: s => Math.min(49, s.y) - 1 });
  const rows = bins.map(b => ({ X: b.x + 1, Y: b.y + 1, ...rates(b) }));
  return [
    { title: "Points per attempt · " + model,
      note: "Expected points use each attempt’s make probability multiplied by its point value. Totals include missing locations.",
      rows: [{ ...rates(shots), Located: located.length, Missing: shots.length - located.length,
        "Coverage %": round(100 * located.length / shots.length) }] },
    { title: "Located attempts by two-foot square", rows, court: rows },
  ];
};
