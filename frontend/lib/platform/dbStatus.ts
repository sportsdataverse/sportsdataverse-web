import type { Document, WithId } from "mongodb";
import { measureDb } from "../dbTiming.ts";
import { connectToDatabase } from "@lib/mongodb";
import type { DbStatusDoc, DbStatusInput } from "./schemas";

/**
 * Latest-snapshot store for pushed database heartbeats (`db_status`
 * collection, one doc per `source`, upserted). The sdv-data droplet cron is
 * the writer; the platform UI is the reader. Staleness is judged client-side
 * from `collected_at`.
 */

const COLLECTION = "db_status";

export async function upsertDbStatus(status: DbStatusInput, actor: string): Promise<void> {
  const { db } = await connectToDatabase();
  // replaceOne (not $set) so optional fields absent from THIS heartbeat —
  // e.g. a stale `error` after recovery — don't linger from the previous one.
  await db.collection(COLLECTION).replaceOne(
    { source: status.source },
    { ...status, reported_by: actor, received_at: new Date().toISOString() },
    { upsert: true }
  );
}

/** The public warehouse count needs one source and no publisher or diagnostic fields. */
export async function readWarehouseFigures() {
  const { db } = await connectToDatabase();
  return measureDb("warehouse.status", () =>
    db.collection(COLLECTION).findOne<Pick<DbStatusDoc, "ok" | "row_estimate" | "table_count" | "collected_at">>(
      { source: "sdv-db" },
      { projection: { _id: 0, ok: 1, row_estimate: 1, table_count: 1, collected_at: 1 }, maxTimeMS: 3000 },
    )
  );
}

export async function listDbStatuses(): Promise<DbStatusDoc[]> {
  const { db } = await connectToDatabase();
  const docs = await measureDb("warehouse.status", () =>
    db.collection(COLLECTION).find({}).sort({ source: 1 }).toArray()
  );
  return docs.map((doc: WithId<Document>) => ({ ...doc, _id: String(doc._id) }) as unknown as DbStatusDoc);
}
