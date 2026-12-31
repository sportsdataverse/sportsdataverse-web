import type { Plan, Operation, Contract } from "./joinPlan.ts";
export const strategies = ["Right", "Left", "Both"] as const;
type Strategy = typeof strategies[number];

// Consolidate complete duplicates only. Every incomplete key retains its original handling.
export function joinSavings(plan: Pick<Plan,"groups"|"output">, operation: Operation, side: Strategy, cap: number | null, contract: Contract) {
  const output = (a: number,b: number) => a && b ? a*b :
    operation === "Full" ? a+b : operation === "Left" ? a : operation === "Right" ? b : 0;
  let blocked = 0, left = 0, right = 0;
  const audit = plan.groups.flatMap(g => {
    const a = side === "Right" ? g.left : Math.min(1,g.left);
    const b = side === "Left" ? g.right : Math.min(1,g.right);
    if ((a > 1 && (contract === "One to one" || contract === "One to many")) ||
        (b > 1 && (contract === "One to one" || contract === "Many to one"))) blocked++;
    if (a === g.left && b === g.right) return [];
    left += g.left - a;
    right += g.right - b;
    const before = output(g.left,g.right), after = output(a,b);
    return [{ side, operation, first_left:g.leftRow, first_right:g.rightRow,
      left_reduction:g.left-a, right_reduction:g.right-b, before, after, saved:before-after }];
  }).sort((a,b) => b.saved - a.saved);
  let remaining = plan.output[operation];
  let needed = cap !== null && remaining <= cap ? 0 : null;
  audit.forEach((row,i) => {
    remaining -= row.saved;
    if (needed === null && cap !== null && remaining <= cap) needed = i+1;
  });
  return { audit, blocked, remaining, needed, left, right, saved:plan.output[operation]-remaining };
}
