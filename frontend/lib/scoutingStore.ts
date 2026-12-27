import type { Collection } from "mongodb";
import type { ReportStore } from "./scoutingReport.ts";

// A trusted organization publisher must provision and synchronously revoke
// these report projections. The web application cannot grant membership.
type Document = {
  _id: string;
  organization: string;
  members: { owner: string; role: "editor" | "viewer" }[];
  expiresAt: Date;
  active: boolean;
  revision: number;
  note: string;
};

export function scoutingStore(collection: Collection<Document>): ReportStore {
  return {
    async read(owner, id) {
      const doc = await collection.findOne({
        _id: id, active: true, expiresAt: { $gt: new Date() }, "members.owner": owner,
      });
      if (!doc || !Array.isArray(doc.members)) return null;
      const matches = doc.members.filter(m => m.owner === owner);
      if (matches.length !== 1) return null;
      return { ...doc, id: doc._id, owner, role: matches[0].role, expiresAt: doc.expiresAt.toISOString() };
    },
    async save({ organization, owner, id, revision, note }) {
      const result = await collection.updateOne({
        _id: id, organization, active: true, expiresAt: { $gt: new Date() },
        members: { $elemMatch: { owner, role: "editor" } }, revision,
      }, { $set: { note }, $inc: { revision: 1 } });
      return result.modifiedCount === 1;
    },
  };
}

export async function loadScoutingStore() {
  const { connectToDatabase } = await import("./mongodb.ts");
  const { db } = await connectToDatabase();
  return scoutingStore(db.collection<Document>("workspace_scouting_reports"));
}
