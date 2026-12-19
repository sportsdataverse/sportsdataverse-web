import { ObjectId, type Db } from "mongodb";
import type { ProjectUpdateInput } from "./projectSchema.ts";

/** Authorization and modification must agree at the instant of the write.
 * Only classify a miss after the write. A concurrent delete cannot report success. */
export async function mutateProject(
  db: Db,
  id: string,
  actor: string,
  isAdmin: boolean,
  change: { kind: "update"; fields: ProjectUpdateInput } | { kind: "delete" }
): Promise<200 | 403 | 404> {
  const projects = db.collection("projects");
  const _id = new ObjectId(id);
  const filter = isAdmin ? { _id } : { _id, createdBy: actor };
  const matched = change.kind === "delete"
    ? (await projects.deleteOne(filter)).deletedCount
    : (await projects.updateOne(filter, {
        $set: { ...change.fields, updatedBy: actor, updatedAt: new Date().toISOString() },
      })).matchedCount;
  if (matched) return 200;
  if (isAdmin) return 404;
  const exists = await projects.findOne({ _id }, { projection: { _id: 1 } });
  return exists ? 403 : 404;
}
