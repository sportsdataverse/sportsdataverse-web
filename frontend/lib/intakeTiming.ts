import type { Db } from "mongodb";
import type { PersonId } from "./people.ts";

/**
 * Once removal wins, replace skipped writes with sequential indexed reads.
 * Do not fetch the profile, recreate a row, or send anything. A failed padding
 * read must not turn a generic acknowledgement into a removal-specific error.
 */
export async function matchIntakeReads(db: Db, personId: PersonId, count: number) {
  const people = db.collection("people");
  for (let i = 0; i < count; i++) {
    try {
      await people.findOne({ _id: personId }, { projection: { _id: 1 }, maxTimeMS: 250 });
    } catch {
      break;
    }
  }
}

// Reads may still complete sooner than writes. Give every accepted public
// submission a common response floor. Slow storage can still exceed it.
export async function finishIntake(start: number, status: number) {
  if (status !== 200) return;
  const remaining = Math.ceil(300 - (performance.now() - start));
  if (remaining > 0) await new Promise<void>(resolve => setTimeout(resolve, remaining));
}
