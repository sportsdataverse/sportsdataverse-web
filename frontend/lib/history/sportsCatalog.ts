import type { Control, Definition } from "./catalog.ts";

const records = (label: string, value: unknown): Control => ({
  label, type: "textarea", initial: JSON.stringify(value, null, 2),
});

export const sportsCatalog = {
  drives: {
    lab: true, title: "Drive builder",
    description: "Find completed football drives by their first snap. Enter * for any offense or period. Margin is from the offense’s perspective.",
    fields: {
      offense: { label: "Offense", initial: "*" },
      period: { label: "Period (5+ for overtime)", initial: "*" },
      minYards: { label: "Yards to goal from", initial: "0", type: "number" },
      maxYards: { label: "Yards to goal to", initial: "100", type: "number" },
      minSeconds: { label: "Seconds left from", initial: "0", type: "number" },
      maxSeconds: { label: "Seconds left to", initial: "900", type: "number" },
      minMargin: { label: "Margin from", initial: "-200", type: "number" },
      maxMargin: { label: "Margin to", initial: "200", type: "number" },
      dataset: records("Drives and ordered snaps (JSON)", [
        { game: "G1", drive: "D1", offense: "Harbor", complete: true, result: "Touchdown", snaps: [
          { id: "p1", order: 1, period: 1, seconds: 6, margin: -3, yardsToGoal: 20, play: "Holding penalty" },
          { id: "p2", order: 2, period: 2, seconds: 900, margin: -3, yardsToGoal: 30, play: "Touchdown pass" },
        ] },
        { game: "G2", drive: "D1", offense: "Valley", complete: true, result: "Field goal", snaps: [
          { id: "p1", order: 1, period: 5, seconds: 116, margin: 0, yardsToGoal: 26, play: "Kick good" },
        ] },
      ]),
    },
  },
} satisfies Record<string, Definition>;
