import { z } from "zod";
import { fail, type Report } from "./read.ts";

// Two-sided standard normal critical values.
const critical = { "90": 1.6448536269514722, "95": 1.959963984540054, "99": 2.5758293035489004 };
const count = z.string().regex(/^\d{1,9}$/).transform(Number);
const form = z.strictObject({
  outcome: z.enum(["Shot made", "Pass completed", "Game won", "Other success"]),
  successes: count, attempts: count, confidence: z.enum(["90", "95", "99"]),
  margin: z.string().regex(/^\d{1,2}(?:\.\d{1,3})?$/).transform(Number).pipe(z.number().min(0.1).max(25)),
});
function percent(p: number) {
  const value = 100 * p;
  // Avoid rounding a rare event or a narrow interval to an exact boundary.
  return +value.toFixed(value < 0.001 || value > 99.999 ? 10 : 3);
}

export const reliability: Report = async params => {
  const { outcome, attempts: n, successes: k, confidence, margin } = form.parse(params);
  if (k > n) fail("Successes cannot exceed attempts.");
  const score = critical[confidence];
  const z2 = score * score;
  // The largest Wilson half-width occurs at p = 0.5 and is z / (2 sqrt(n + z²)).
  const required = Math.ceil(z2 * (1 / (4 * (margin / 100) ** 2) - 1));
  const p = n ? k / n : 0;
  const center = (k + z2 / 2) / (n + z2);
  const half = score * Math.sqrt(n * p * (1 - p) + z2 / 4) / (n + z2);
  return [{
    title: outcome + " · " + confidence + "% Wilson interval",
    note: (n ? "" : "No estimate without attempts. ") +
      "Assumes independent attempts with a common success probability. Exclude unresolved outcomes. Repeated matchups and streaks can violate independence.",
    rows: [{
      Successes: k, Attempts: n, "Rate %": n ? percent(p) : null,
      "Lower %": n ? percent(Math.max(0, center - half)) : null,
      "Upper %": n ? percent(Math.min(1, center + half)) : null,
    }],
  }, {
    title: "Sample size for the target precision",
    note: "The margin is half the interval width. The target uses a conservative 50% success rate. Other rates may need fewer attempts.",
    rows: [{ "Margin (percentage points)": margin, "Required attempts": required, "Additional attempts": Math.max(0, required - n) }],
  }];
};
