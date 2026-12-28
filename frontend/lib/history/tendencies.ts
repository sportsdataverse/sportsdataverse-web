import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key, margin, wildcard, yards } from "./sportsInput.ts";

const snap = z.strictObject({
  game: key, id: key, opponent: key, personnel: key, down: z.int().min(1).max(4),
  distance: yards, margin, call: z.enum(["run", "dropback", "unknown"]),
});
const input = z.strictObject({
  personnel: wildcard, opponent: wildcard, down: z.enum(["*", "1", "2", "3", "4"]),
  minDistance: integer.pipe(yards), maxDistance: integer.pipe(yards),
  state: z.enum(["*", "Leading", "Tied", "Trailing"]),
  dataset: dataset.pipe(z.array(snap).max(1500)),
});
type Counts = Record<z.infer<typeof snap>["call"], number>;
const empty = (): Counts => ({ run: 0, dropback: 0, unknown: 0 });
function stats(c: Counts) {
  const eligible = c.dropback + c.run;
  return {
    Snaps: eligible + c.unknown, Classified: eligible, Dropbacks: c.dropback, Runs: c.run,
    Unclassified: c.unknown, "Pass %": eligible ? round(100 * c.dropback / eligible) : null,
  };
}

export const tendencies: Report = async params => {
  const q = input.parse(params);
  if (q.minDistance > q.maxDistance) fail("Check the distance range.");
  distinct(q.dataset.map(s => s.game + "/" + s.id));
  const total = empty();
  const groups = new Map<string, { sample: Counts; snap: z.infer<typeof snap>; state: string }>();
  for (const play of q.dataset) {
    const state = play.margin > 0 ? "Leading" : play.margin < 0 ? "Trailing" : "Tied";
    if ((q.personnel !== "*" && q.personnel !== play.personnel) || (q.opponent !== "*" && q.opponent !== play.opponent)
      || (q.down !== "*" && q.down !== String(play.down)) || (q.state !== "*" && q.state !== state)
      || play.distance < q.minDistance || play.distance > q.maxDistance) continue;
    const id = [play.personnel, play.opponent, play.down, play.distance, state].join("/");
    const group = groups.get(id) ?? { sample: empty(), snap: play, state };
    group.sample[play.call]++;
    total[play.call]++;
    groups.set(id, group);
  }
  return [
    { title: "Matching snaps", rows: [stats(total)], note: "Pass percentage = dropbacks ÷ classified snaps × 100." },
    { title: "Situations", rows: [...groups.values()].map(({ sample, snap, state }) => ({
      Personnel: snap.personnel, Opponent: snap.opponent, Down: snap.down, Distance: snap.distance,
      State: state, ...stats(sample),
    })) },
  ];
};
