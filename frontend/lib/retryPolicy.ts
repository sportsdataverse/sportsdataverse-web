import type { Scenario } from "./responseDeck.ts";

export const initialPolicy = {
  attempts: "5", ceiling: "4000", seed: "42", deadline: "60000", cancel: "", method: "GET",
};
type Policy = typeof initialPolicy;

function run(scenario: Scenario, policy: Policy, jitter: boolean) {
  const seen = new Set<number>();
  const events: { atMs: number; status: number; outcome: string; accepted: number }[] = [];
  let seed = +policy.seed;
  let clock = 0, wait = 0, attempts = 0, repeats = 0, duplicates = 0;
  let checkpoint: string | null = null;
  const cancelAt = policy.cancel === "" ? Infinity : +policy.cancel;
  const finish = (reason: string) => ({
    attempts, elapsedMs: clock, waitMs: wait, records: seen.size, duplicates, checkpoint, events, reason,
  });

  for (const step of scenario.steps) {
    if (attempts === +policy.attempts) return finish("Attempt limit reached");
    if (clock >= cancelAt) return finish("Cancelled");
    // Exponential backoff starts at 500 ms. Never shorten a server wait.
    let delay = 0;
    if (repeats) {
      const cap = Math.min(+policy.ceiling, 500 * 2 ** (repeats - 1));
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const previous = scenario.steps[attempts - 1];
      const minimum = Math.max(previous.delayMs ?? 0, (previous.resumeAtMs ?? 0) - clock);
      delay = Math.max(minimum, jitter ? Math.floor((seed / 4294967296) * (cap + 1)) : cap);
    }
    if (clock + delay + step.ms > +policy.deadline) return finish("Next attempt would miss the deadline");
    wait += Math.min(delay, cancelAt - clock);
    if (clock + delay >= cancelAt) {
      clock = cancelAt;
      return finish("Cancelled during wait");
    }
    clock += delay;
    attempts++;
    if (clock + step.ms > cancelAt) {
      clock = cancelAt;
      return finish("Cancelled during request");
    }
    clock += step.ms;
    const before = seen.size;
    const validated = step.status === 200 && step.ids !== undefined;
    if (validated) {
      for (const id of step.ids!) {
        if (seen.has(id)) duplicates++;
        seen.add(id);
      }
      checkpoint = step.cursor ?? null;
      repeats = 0;
    } else {
      repeats++;
    }
    const outcome = validated ? "Validated page" : step.status === 200 ? "Malformed page" :
      step.status === 0 ? "Network loss" : step.stop ? "Stopped" : "Transient failure";
    events.push({ atMs: clock, status: step.status, outcome, accepted: seen.size - before });
    if (policy.method !== "GET") return finish("Write blocked from replay");
    if (step.stop || ![0, 200, 408, 429, 500, 502, 503, 504].includes(step.status)) return finish("Stopped by scenario");
  }
  return finish("End of fixture");
}

export function comparePolicies(scenario: Scenario, policy: Policy) {
  const count = (s: string) => /^\d{1,8}$/.test(s);
  if (![policy.attempts, policy.ceiling, policy.seed, policy.deadline].every(count)
    || (policy.cancel !== "" && !count(policy.cancel)) || +policy.attempts < 1 || +policy.attempts > 20) {
    return "Use 1–20 attempts and nonnegative whole numbers up to eight digits. Leave cancellation blank to run through.";
  }
  return { seeded: run(scenario, policy, true), fixed: run(scenario, policy, false) };
}
