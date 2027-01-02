import { ensureWebIndex } from "./webIndexes.ts";
import { createHmac, randomUUID } from "node:crypto";
import type { Db } from "mongodb";

export const LIVE_SEGMENT_MS = 45_000;
type Slots = { _id: string; leases: { token: string; until: Date }[]; expiresAt: Date };
export type LiveSlot = { count: number; release: () => Promise<void> };
let ready: Promise<string> | undefined;
const collection = (db: Db) => db.collection<Slots>("workspace_live_slots");

/** One atomic admission per account shared across web workers and tabs.
 * Release uses a connection-specific token. Expiry handles dropped workers
 * even before the TTL monitor deletes the document. */
export async function reserveLiveSlot(owner: string, cap: number): Promise<LiveSlot | null> {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Live sessions unavailable");
  if (!owner || !Number.isSafeInteger(cap) || cap < 1 || cap > 16) return null;
  const { connectToDatabase } = await import("./mongodb.ts");
  const { db } = await connectToDatabase();
  const slots = collection(db);
  ready ??= ensureWebIndex(db, "slots")
    .catch(error => { ready = undefined; throw error; });
  await ready;
  const id = createHmac("sha256", secret).update("live-slot:v1\0").update(owner).digest("hex");
  const token = randomUUID();
  const row = await slots.findOneAndUpdate({ _id: id }, [
    { $set: {
      expiresAt: { $add: ["$$NOW", 2 * LIVE_SEGMENT_MS] },
      leases: { $filter: {
        input: { $ifNull: ["$leases", []] }, as: "lease", cond: { $gt: ["$$lease.until", "$$NOW"] },
      } },
    } },
    { $set: { leases: { $cond: [
      { $lt: [{ $size: "$leases" }, cap] },
      { $concatArrays: ["$leases", [{ token, until: "$expiresAt" }]] },
      "$leases",
    ] } } },
  ], { upsert: true, returnDocument: "after" });
  if (!row?.leases.some(lease => lease.token === token)) return null;
  return {
    count: row.leases.length,
    release: async () => { await slots.updateOne({ _id: id }, { $pull: { leases: { token } } }); },
  };
}
