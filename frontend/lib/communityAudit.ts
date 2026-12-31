import type { Db, ObjectId } from "mongodb";

// Write-only. No access to the admin-only community reader.
export type AuditEntry = {
  kind: "export" | "dnc_on" | "dnc_off";
  by: string;
  at: Date;
  personId?: ObjectId;
  params?: string;
  count?: number;
};

export async function audit(db: Db, entry: AuditEntry): Promise<void> {
  await db.collection<AuditEntry>("admin_audit").insertOne(entry);
}
